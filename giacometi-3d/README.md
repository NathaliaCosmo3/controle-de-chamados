# Giacometi 3D — Gestão

Interface em preto e azul, com propostas em PDF branco e azul.

Aplicativo privado para organizar uma operação de impressão 3D: estoque de rolos, consumo em gramas, cálculo de preço, propostas em PDF, vendas e pagamentos.

## Fluxo

1. Cadastre os rolos com capacidade, saldo e preço. O custo por kg é calculado pelo preço e peso original.
2. Informe gramas por peça, quantidade e horas totais do lote na calculadora. É possível combinar várias cores e materiais.
3. Informe potência média, tarifa de energia, custo da máquina por hora, trabalho manual, embalagem e outros custos. Consumo em kWh medido pode substituir a estimativa.
4. Crie e salve o orçamento, visualize ou baixe o PDF. Os custos internos não aparecem na proposta.
5. Aprove o orçamento para criar uma venda. Inicie a produção para descontar o material uma única vez. A operação é atômica: falta de qualquer filamento impede toda a baixa.
6. Registre pagamentos e reembolsos. Vendido, recebido e saldo a receber são indicadores separados.

## Cálculos

- Material: preço do rolo / capacidade em gramas × gramas por peça × quantidade.
- Energia: potência média em W / 1.000 × horas totais × tarifa em R$/kWh. Quando há kWh medidos, o consumo informado substitui a estimativa.
- Máquina: horas totais × custo de máquina por hora (informe depreciação e manutenção nesse custo).
- Trabalho manual: horas × valor por hora.
- Embalagem e outros gastos: valor total do lote.
- Reserva para imprevistos: percentual sobre os custos acima.
- Preço: custo / (1 − margem − taxas), com arredondamento do preço unitário para cima em centavos.

O custo de energia depende da potência média informada ou do consumo medido. A impressora não fornece automaticamente uma medição elétrica neste aplicativo. O campo de taxas pode reunir taxas de pagamento e outros percentuais pertinentes ao preço.

## Dados e autenticação

Interface em React/Vinext. Dados por usuário autenticado em Cloudflare D1, com revisão para impedir gravações concorrentes silenciosas. A publicação é privada. Não há clientes, vendas ou credenciais reais no código. A demonstração é temporária e não altera o banco.

Orçamentos guardam os dados da empresa e dos itens da emissão. Não se editam propostas já convertidas em vendas; use duplicação. Não se excluem rolos vinculados a propostas. Cancelar uma produção não devolve fisicamente material consumido; um ajuste de peso registra a correção real. Cópias JSON e CSV podem ser exportadas; não há importação automática nesta versão.

## Aplicativo instalável e dados online

O botão **Instalar aplicativo** disponibiliza a instalação pelo navegador no Windows, Android e iPhone/iPad. O app tem ícone e abre em janela própria. Registros continuam no banco online da conta e exigem internet; o service worker não armazena respostas de APIs nem dados comerciais. Sem rede, uma tela informa a necessidade de reconectar. A instalação no aparelho precisa ser concluída pelo usuário no navegador.

## Impressoras

Painel preparado para Bambu Lab A1, A1 mini e Flashforge Creator 5. Enquanto não há leitura, o status é manual. Na aba Impressoras, baixe o pacote Windows, extraia-o e gere a configuração privada. Coloque o JSON junto de `CONECTAR.cmd` e execute esse iniciador. A opção 1 configura o acesso; a opção 2 testa e inicia o monitoramento. O iniciador usa Python 3.10+ e um ambiente isolado na pasta. O modo `--test` confirma o acesso ao painel e a resposta real das máquinas sem criar leituras fictícias. Um computador na rede das impressoras deve rodar o conector Python. São necessários IP local, número de série e código de acesso LAN/check code; na Bambu, um certificado autorizado e fixado durante a configuração. A conexão depende de firmware e configuração LAN. O adaptador Flashforge é experimental e segue a interface local `/detail` utilizada por implementações abertas.

O conector só lê status: não inicia, pausa, cancela ou limpa a mesa. Concluída significa aguardar retirada; ociosa não garante mesa fisicamente livre. Ausência de leitura recente nunca vira disponibilidade. O painel invalida leituras após 2 minutos. O consumo de filamento continua vinculado à ação de produção da venda.

Sem testes físicos nas máquinas da empresa. Confira os estados reais no primeiro uso. Não coloque os arquivos de configuração com chaves no GitHub. As chaves do servidor são fornecidas por variáveis secretas de ambiente, nunca pelo código.

Referências de integração:
- Bambu Lab: https://blog.bambulab.com/updates-and-third-party-integration-with-bambu-connect/
- Campos de status do Bambu Studio: https://github.com/bambulab/BambuStudio/blob/master/src/slic3r/GUI/DeviceManager.cpp
- API do cliente MQTT: https://eclipse.dev/paho/files/paho.mqtt.python/html/client.html
- Implementação primária de monitoramento Creator 5: https://github.com/varavut/FlashforgeCreator5WebUI

## Verificação

- `npx tsc --noEmit`
- `node tests/business.test.mjs`
- `python tests/connector_test.py`
- `npm run build`

Banco: esquema em `db/schema.ts`, migrações em `drizzle/`. O arquivo `.openai/hosting.json` configura a publicação. As variáveis `SITE_BRIDGE_TOKEN` (secreta) e `SITE_PUBLIC_ORIGIN` permitem gerar configurações do conector para o proprietário autenticado.

O ZIP público é reproduzível por `python scripts/package-connector.py` e contém apenas três arquivos de programa/orientação. Configurações privadas nunca entram no pacote. O envio ao painel rejeita redirecionamentos e exige confirmação JSON para não confundir uma página de login com telemetria recebida.
