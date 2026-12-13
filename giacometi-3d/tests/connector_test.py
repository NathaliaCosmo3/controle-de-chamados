import importlib.util
import unittest
from unittest.mock import patch, MagicMock
from urllib.error import HTTPError
from pathlib import Path
spec=importlib.util.spec_from_file_location('connector',Path(__file__).parents[1]/'public'/'giacometi_connector.py')
connector=importlib.util.module_from_spec(spec);spec.loader.exec_module(connector)
class StatusTests(unittest.TestCase):
    def test_bambu_states(self):
        self.assertEqual(connector.normalize_bambu({'gcode_state':'RUNNING','mc_percent':42})['status'],'printing')
        self.assertEqual(connector.normalize_bambu({'gcode_state':'FINISH'})['status'],'finished')
        self.assertEqual(connector.normalize_bambu({'gcode_state':'IDLE'})['status'],'idle')
        self.assertEqual(connector.normalize_bambu({})['status'],'unknown')
        self.assertEqual(connector.normalize_bambu({'gcode_state':'IDLE','print_error':123})['status'],'error')
    def test_flashforge_units(self):
        report=connector.normalize_flashforge({'code':0,'detail':{'status':'printing','printProgress':.42,'estimatedTime':120,'printFileName':'teste.gcode'}})
        self.assertEqual(report['progress'],42)
        self.assertEqual(report['remainingMinutes'],2)
        self.assertEqual(connector.normalize_flashforge({'detail':{'status':'completed'}})['status'],'finished')
        self.assertEqual(connector.normalize_flashforge({'detail':{}})['status'],'unknown')
        with self.assertRaises(ValueError):connector.normalize_flashforge({'code':-2})
    def test_local_addresses(self):
        self.assertEqual(connector.local_ip('192.168.1.20'),'192.168.1.20')
        for value in ['8.8.8.8','127.0.0.1','169.254.1.1','192.168.1.20:8898']:
            with self.assertRaises(ValueError):connector.local_ip(value)
class ConnectionChecks(unittest.TestCase):
    def test_receipt_validation(self):
        config={'site_url':'https://example.chatgpt.site','site_token':'test-site-key','bridge_token':'test-bridge-key'}
        response=MagicMock();response.status=200;response.read.return_value=b'{"ok":true,"count":0}'
        response.__enter__.return_value=response
        opener=MagicMock();opener.open.return_value=response
        with patch.object(connector,'build_opener',return_value=opener):
            self.assertTrue(connector.send_reports(config,[])['ok'])
            response.read.return_value=b'<html>Login</html>'
            with self.assertRaises(ValueError):connector.send_reports(config,[])
            response.read.return_value=b'{"ok":true,"count":5}'
            with self.assertRaises(ValueError):connector.send_reports(config,[])
        with self.assertRaises(ValueError):connector.send_reports({**config,'site_url':'http://example.chatgpt.site'},[])
        self.assertIsNone(connector.NoRedirect().redirect_request(None,None,302,'',{},'https://another.example'))
    def test_no_printers_means_no_success(self):
        with patch.object(connector,'send_reports',return_value={'ok':True,'count':0}):
            self.assertFalse(connector.test_connections({'printers':[]},Path('.')))
    def test_cloud_failure_prevents_success(self):
        with patch.object(connector,'send_reports',side_effect=HTTPError('https://example.chatgpt.site',401,'',None,None)):
            self.assertFalse(connector.test_connections({'printers':[]},Path('.')))

if __name__=='__main__':unittest.main()
