"""Build do pacote público, sem configuração ou credenciais."""
from pathlib import Path
import zipfile
root=Path(__file__).resolve().parents[1]
files={'CONECTAR.cmd':root/'connector/windows/CONECTAR.cmd','LEIA_ME.txt':root/'connector/windows/LEIA_ME.txt','giacometi_connector.py':root/'public/giacometi_connector.py'}
with zipfile.ZipFile(root/'public/Giacometi3D_Conector_Windows.zip','w',compression=zipfile.ZIP_DEFLATED) as archive:
    for name,path in files.items():
        entry=zipfile.ZipInfo(name,date_time=(2026,12,13,12,0,0))
        entry.compress_type=zipfile.ZIP_DEFLATED
        entry.external_attr=0o644<<16
        archive.writestr(entry,path.read_bytes())
print('Pacote Windows: 3 arquivos, sem chaves privadas.')
