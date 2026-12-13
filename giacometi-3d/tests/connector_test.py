import importlib.util
import unittest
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
if __name__=='__main__':unittest.main()
