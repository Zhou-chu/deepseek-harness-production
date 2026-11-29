import sys, unittest, subprocess
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'ops'))
from desktop import failure_details

class DeploymentDiagnosticTests(unittest.TestCase):
    def test_preserves_stage_exit_code_and_numeric_sidebar_metrics(self):
        err = subprocess.CalledProcessError(1, ['node'], stderr=b'Error: Sidebar session unavailable {"counts":{"workspaces":34,"sessions":0,"overflow":0},"list":[],"pending":[{"path":"/api/session/list","ms":34667}]}\n')
        details = failure_details('browser-acceptance', err)
        self.assertEqual(details['stage'], 'browser-acceptance')
        self.assertEqual(details['exitCode'], 1)
        self.assertIn('34667', details['browserPhase'])

    def test_diagnostic_schema_drops_unknown_fields_and_routes(self):
        err = subprocess.CalledProcessError(1, ['node'], stderr=b'Error: Sidebar session unavailable {"counts":{"workspaces":1,"sessions":0,"overflow":0,"name":"private"},"list":[{"recent":true,"ms":10,"cursor":"private"}],"pending":[{"path":"/private","ms":3}]}')
        result = failure_details('browser-acceptance', err)['browserPhase']
        self.assertNotIn('private', result)
        self.assertIn('"recent":true', result)

    def test_preserves_existing_probe_stage_without_raw_error_message(self):
        err = subprocess.CalledProcessError(1, ['node'], stderr=b'production-probe-failure {"phase":"latest-page-api","name":"TypeError","cause":"ETIMEDOUT","message":"private session"}\n')
        self.assertEqual(failure_details('browser-acceptance', err)['probe'], {'phase':'latest-page-api','name':'TypeError','cause':'ETIMEDOUT'})

    def test_preserves_plugin_inventory_probe_phase(self):
        err = subprocess.CalledProcessError(1, ['node'], stderr=b'production-probe-failure {"phase":"plugin-inventory","name":"Error"}\n')
        self.assertEqual(failure_details('browser-acceptance', err)['probe'], {'phase':'plugin-inventory','name':'Error'})

    def test_preserves_gtep_first_render_diagnostics(self):
        err = subprocess.CalledProcessError(1, ['node'], stderr=b'Error: GTEP first render unavailable {"selected":"true","network":{},"pending":[]}\n')
        self.assertIn('GTEP first render unavailable', failure_details('browser-acceptance', err)['browserPhase'])

    def test_omits_unstructured_stderr_and_secret_values(self):
        err = subprocess.CalledProcessError(2, ['node'], stderr=b'TimeoutError: unrelated private session text\n')
        self.assertEqual(failure_details('start-service', err), {'kind':'CalledProcessError','stage':'start-service','exitCode':2})
        self.assertEqual(failure_details('replace-managed-files', OSError('private path')), {'kind':'OSError','stage':'replace-managed-files'})

if __name__ == '__main__':
    unittest.main()
