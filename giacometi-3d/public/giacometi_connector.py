#!/usr/bin/env python3
"""Giacometi 3D: conector local de monitoramento. Não envia comandos de impressão.
Python 3.10+. Bambu: pip install 'paho-mqtt>=2,<3'.
Execute: python giacometi_connector.py --setup
Depois: python giacometi_connector.py
Configuração privada: giacometi_config.json, obtida no painel.
"""
import argparse
import getpass
import hashlib
import ipaddress
import json
import math
import socket
import ssl
import threading
import time
from pathlib import Path
from urllib.request import Request, build_opener, ProxyHandler, HTTPRedirectHandler
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit


def num(value):
    try:
        v = float(value)
        return v if math.isfinite(v) and v >= 0 else None
    except (TypeError, ValueError):
        return None


def normalize_bambu(data):
    raw = str(data.get('gcode_state', '')).upper()
    states = {'IDLE': 'idle', 'RUNNING': 'printing', 'PREPARE': 'printing',
              'PAUSE': 'paused', 'FINISH': 'finished', 'FAILED': 'error'}
    status = states.get(raw, 'unknown')
    if num(data.get('print_error')) not in (None, 0):
        status = 'error'
    progress = num(data.get('mc_percent'))
    return {'status': status, 'progress': min(progress, 100) if progress is not None else None,
            'remainingMinutes': num(data.get('mc_remaining_time')),
            'job': str(data.get('subtask_name') or data.get('gcode_file') or '')[:300],
            'detail': raw[:300]}


def normalize_flashforge(response):
    if response.get('code') not in (None, 0):
        raise ValueError('A impressora rejeitou a leitura. Revise serial e check code.')
    data = response.get('detail')
    if not isinstance(data, dict):
        raise ValueError('Firmware retornou formato de status não reconhecido.')
    raw = str(data.get('status', '')).lower()
    states = {'ready': 'idle', 'idle': 'idle', 'printing': 'printing',
              'busy': 'printing', 'heating': 'printing', 'calibrating': 'printing',
              'paused': 'paused', 'pausing': 'paused', 'completed': 'finished',
              'error': 'error', 'canceling': 'printing', 'cancelling': 'printing'}
    progress = num(data.get('printProgress'))
    if progress is not None:
        progress = min(100, progress * 100 if progress <= 1 else progress)
    remaining = num(data.get('estimatedTime'))
    return {'status': states.get(raw, 'unknown'), 'progress': progress,
            'remainingMinutes': remaining / 60 if remaining is not None else None,
            'job': str(data.get('printFileName') or '')[:300], 'detail': raw[:300]}


def local_ip(host):
    address = ipaddress.ip_address(host)
    if not address.is_private or address.is_loopback or address.is_link_local or address.is_multicast:
        raise ValueError('Use o endereço IP privado da impressora na sua rede.')
    return str(address)


def blank_report(printer, status='unknown', detail='Aguardando leitura'):
    return {'printerId': printer['id'], 'status': status, 'progress': None,
            'remainingMinutes': None, 'job': '', 'detail': detail[:300]}


class BambuMonitor:
    def __init__(self, config, base):
        import paho.mqtt.client as mqtt
        self.config = config
        self.data = {}
        self.last_seen = 0
        self.connected = False
        self.last_error = ''
        self.lock = threading.Lock()
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        context.check_hostname = False  # identidade vinculada ao certificado aprovado na configuração
        context.verify_mode = ssl.CERT_REQUIRED
        context.load_verify_locations(cafile=str(base / config['ca_file']))
        if hasattr(ssl, 'VERIFY_X509_PARTIAL_CHAIN'):
            context.verify_flags |= ssl.VERIFY_X509_PARTIAL_CHAIN
        self.client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
        self.client.username_pw_set('bblp', config['access_code'])
        self.client.tls_set_context(context)
        self.client.on_connect = self.on_connect
        self.client.on_disconnect = self.on_disconnect
        self.client.on_message = self.on_message
        self.client.reconnect_delay_set(min_delay=3, max_delay=60)
        self.client.connect_async(local_ip(config['host']), 8883, keepalive=45)
        self.client.loop_start()

    def on_connect(self, client, userdata, flags, reason, properties):
        if reason == 0:
            self.connected = True
            self.last_error = ''
            client.subscribe('device/' + self.config['serial'] + '/report', qos=0)
        else:
            self.last_error = 'A impressora recusou a autenticação MQTT.'

    def on_disconnect(self, client, userdata, flags, reason, properties):
        self.connected = False
        self.last_seen = 0

    def on_message(self, client, userdata, message):
        try:
            data = json.loads(message.payload).get('print')
            if isinstance(data, dict):
                with self.lock:
                    self.data.update(data)
                    self.last_seen = time.monotonic()
        except (ValueError, TypeError):
            pass

    def report(self):
        with self.lock:
            if not self.connected:
                return blank_report(self.config, 'offline', self.last_error or 'Sem conexão MQTT')
            if time.monotonic() - self.last_seen > 90:
                return blank_report(self.config, 'unknown', 'Sem leitura recente')
            return {'printerId': self.config['id'], **normalize_bambu(self.data)}

    def close(self):
        self.client.disconnect()
        self.client.loop_stop()


def flashforge_report(printer):
    host = local_ip(printer['host'])
    body = {'serialNumber': printer['serial'], 'checkCode': printer['access_code']}
    request = Request('http://' + host + ':8898/detail',
                      data=json.dumps(body).encode(),
                      headers={'Content-Type': 'application/json'}, method='POST')
    # A API LAN da Flashforge usa HTTP. Não encaminhar esta porta na internet.
    opener = build_opener(ProxyHandler({}))
    with opener.open(request, timeout=6) as response:
        data = json.loads(response.read(1000000))
    return {'printerId': printer['id'], **normalize_flashforge(data)}


def save_config(path, config):
    path.write_text(json.dumps(config, ensure_ascii=False, indent=2), encoding='utf-8')
    try:
        path.chmod(0o600)
    except OSError:
        pass


def setup(config, path):
    print('Configure as impressoras no mesmo Wi-Fi/rede deste computador.')
    print('Pressione Enter no IP para manter a impressora sem configuração.')
    for printer in config.get('printers', []):
        try:
            print('\n' + printer['name'])
            host = input('IP da impressora [' + printer.get('host', '') + ']: ').strip() or printer.get('host', '')
            if not host:
                continue
            printer['host'] = local_ip(host)
            printer['serial'] = input('Número de série [' + printer.get('serial', '') + ']: ').strip() or printer.get('serial', '')
            printer['access_code'] = getpass.getpass('Código de acesso LAN / Check code (Enter mantém): ').strip() or printer.get('access_code', '')
            if not printer['serial'] or not printer['access_code']:
                print('Dados incompletos; complete-os antes de iniciar.')
                continue
            if printer['kind'] == 'bambu':
                if not printer.get('ca_file') or not (path.parent / printer['ca_file']).exists():
                    # Obtém somente o certificado, sem transmitir código de acesso.
                    context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
                    context.check_hostname = False
                    context.verify_mode = ssl.CERT_NONE
                    with socket.create_connection((host, 8883), timeout=8) as sock:
                        with context.wrap_socket(sock, server_hostname=host) as tls:
                            cert = tls.getpeercert(binary_form=True)
                    fingerprint = hashlib.sha256(cert).hexdigest()
                    print('Certificado apresentado pela impressora, SHA256:\n' + fingerprint)
                    print('Confira que este IP pertence à sua impressora na sua rede de confiança.')
                    if input('Deseja confiar e fixar este certificado? Digite CONFIAR: ').strip() != 'CONFIAR':
                        printer['ca_file'] = ''
                        print('Certificado não autorizado. Impressora continuará sem conexão.')
                        continue
                    folder = path.parent / 'certificados_giacometi'
                    folder.mkdir(exist_ok=True)
                    filename = hashlib.sha256(printer['id'].encode()).hexdigest()[:16] + '.pem'
                    certpath = folder / filename
                    certpath.write_text(ssl.DER_cert_to_PEM_cert(cert), encoding='ascii')
                    printer['ca_file'] = str(certpath.relative_to(path.parent))
            save_config(path, config)
        except Exception as error:
            print(printer['name'] + ': ' + explain_error(error))
        finally:
            save_config(path, config)
    save_config(path, config)
    print('\nConfiguração salva. Execute novamente sem --setup para monitorar.')


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        return None


def send_reports(config, reports):
    site = config.get('site_url', '').rstrip('/')
    parsed = urlsplit(site)
    if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment:
        raise ValueError('Use o endereço HTTPS original do painel, sem caminhos adicionais.')
    request = Request(site + '/api/bridge/report', data=json.dumps(reports).encode(),
                      headers={'Content-Type': 'application/json',
                               'OAI-Sites-Authorization': 'Bearer ' + config['site_token'],
                               'X-Giacometi-Bridge': config['bridge_token']}, method='POST')
    with build_opener(NoRedirect()).open(request, timeout=15) as response:
        if response.status != 200:
            raise ValueError('O painel não confirmou o recebimento.')
        data = json.loads(response.read(10000))
        if not isinstance(data, dict) or data.get('ok') is not True or data.get('count') != len(reports):
            raise ValueError('O painel não confirmou uma leitura válida.')
        return data


def explain_error(error):
    if isinstance(error, HTTPError):
        if error.code in (301, 302, 303, 307, 308, 401, 403):
            return 'O painel não autorizou o conector. Gere uma nova configuração privada no app.'
        return 'O painel retornou HTTP ' + str(error.code) + '. Confira a configuração.'
    if isinstance(error, ssl.SSLCertVerificationError):
        return 'O certificado da Bambu não foi validado. Confira a máquina e refaça a configuração do certificado.'
    if isinstance(error, FileNotFoundError):
        return 'Arquivo de configuração ou certificado não encontrado.'
    if isinstance(error, ModuleNotFoundError):
        return 'Cliente MQTT ausente. Abra o arquivo CONECTAR.cmd para prepará-lo.'
    if isinstance(error, (TimeoutError, socket.timeout)):
        return 'A máquina não respondeu a tempo. Confira o IP e a rede Wi-Fi.'
    if isinstance(error, ConnectionRefusedError):
        return 'A máquina recusou a conexão. Confira o IP e se o acesso local está habilitado.'
    if isinstance(error, URLError):
        return 'Não foi possível alcançar o painel ou a impressora. Confira a rede e a internet.'
    if isinstance(error, ValueError):
        return str(error)[:250]
    return 'Falha de conexão (' + type(error).__name__ + '). Revise o IP, os dados de acesso e o firmware.'


def make_monitors(config, base):
    monitors = {}
    for p in config.get('printers', []):
        if p.get('kind') == 'bambu' and all(p.get(k) for k in ('host', 'serial', 'access_code', 'ca_file')):
            try:
                monitors[p['id']] = BambuMonitor(p, base)
            except Exception as error:
                print(p['name'] + ': ' + explain_error(error))
    return monitors


def test_connections(config, base):
    print('TESTE REAL DE CONEXÃO — GIACOMETI 3D')
    print('Nenhuma impressão será iniciada ou interrompida.')
    try:
        send_reports(config, [])
        print('Painel online: acesso confirmado.')
    except Exception as error:
        print('Painel online: ' + explain_error(error))
        return False
    printers = config.get('printers', [])
    monitors = make_monitors(config, base)
    connected = 0
    try:
        deadline = time.monotonic() + 15
        while monitors and time.monotonic() < deadline and any(not m.connected or m.report()['status'] == 'unknown' for m in monitors.values()):
            time.sleep(.25)
        for p in printers:
            if not all(p.get(k) for k in ('host', 'serial', 'access_code')):
                print(p['name'] + ': preencha IP, número de série e código de acesso.')
                continue
            if p.get('kind') == 'bambu':
                monitor = monitors.get(p['id'])
                if not monitor or not monitor.connected:
                    print(p['name'] + ': sem conexão MQTT. Confira o modo local, código e certificado.')
                    continue
                connected += 1
                report = monitor.report()
                if report['status'] == 'unknown':
                    print(p['name'] + ': autenticação confirmada; aguardando o primeiro estado completo.')
                else:
                    print(p['name'] + ': leitura recebida — ' + report['status'])
            elif p.get('kind') == 'flashforge':
                try:
                    report = flashforge_report(p)
                    connected += 1
                    print(p['name'] + ': leitura recebida — ' + report['status'])
                except Exception as error:
                    print(p['name'] + ': ' + explain_error(error))
        print(str(connected) + ' de ' + str(len(printers)) + ' impressoras responderam.')
        if not connected:
            print('Nenhuma máquina respondeu. Revise os dados antes de iniciar o monitoramento.')
        elif connected < len(printers):
            print('Conexão parcial. As máquinas sem resposta precisam de revisão ou podem estar desligadas.')
        return connected > 0
    finally:
        for monitor in monitors.values():
            monitor.close()


def run(config, base):
    monitors = make_monitors(config, base)
    printers = config.get('printers', [])
    interval = max(15, min(120, int(config.get('interval_seconds', 20))))
    print('Monitoramento iniciado. Mantenha este computador ligado. Ctrl+C para encerrar.')
    try:
        while True:
            reports = []
            for p in printers:
                report = blank_report(p, detail='Complete a configuração local')
                if p['id'] in monitors:
                    report = monitors[p['id']].report()
                elif p.get('kind') == 'flashforge' and all(p.get(k) for k in ('host', 'serial', 'access_code')):
                    try:
                        report = flashforge_report(p)
                    except ValueError:
                        report = blank_report(p, 'unknown', 'Resposta não reconhecida; revise o firmware e os dados de acesso')
                    except Exception:
                        report = blank_report(p, 'offline', 'Sem resposta na rede local')
                reports.append(report)
            try:
                send_reports(config, reports)
                print(time.strftime('%H:%M:%S') + ' · ' + ' | '.join(p['name'] + ': ' + r['status'] for p, r in zip(printers, reports)))
            except Exception as error:
                print('Não foi possível atualizar: ' + explain_error(error))
            time.sleep(interval)
    finally:
        for monitor in monitors.values():
            monitor.close()


def main():
    parser = argparse.ArgumentParser(description='Conector local Giacometi 3D')
    parser.add_argument('--config', default='giacometi_config.json')
    parser.add_argument('--setup', action='store_true')
    parser.add_argument('--test', action='store_true')
    args = parser.parse_args()
    path = Path(args.config).resolve()
    if not path.exists():
        raise SystemExit('Baixe giacometi_config.json na aba Impressoras e coloque na mesma pasta deste programa.')
    config = json.loads(path.read_text(encoding='utf-8'))
    if args.setup:
        setup(config, path)
    elif args.test:
        if not test_connections(config, path.parent):
            raise SystemExit(1)
    else:
        run(config, path.parent)


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print('\nConector encerrado. O painel indicará ausência de atualização após 2 minutos.')
    except Exception as error:
        print('Falha: ' + explain_error(error))
        raise SystemExit(1)
