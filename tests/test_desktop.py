import sys, unittest, subprocess, tempfile, importlib.util
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'ops'))
from desktop import failure_details
spec = importlib.util.spec_from_file_location(
    'profile_rehearsal', Path(__file__).resolve().parents[1] / 'ops' / 'profile-rehearsal.py')
profile_rehearsal = importlib.util.module_from_spec(spec)
spec.loader.exec_module(profile_rehearsal)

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

    def test_omits_unstructured_stderr_and_secret_values(self):
        err = subprocess.CalledProcessError(2, ['node'], stderr=b'TimeoutError: unrelated private session text\n')
        self.assertEqual(failure_details('start-service', err), {'kind':'CalledProcessError','stage':'start-service','exitCode':2})
        self.assertEqual(failure_details('replace-managed-files', OSError('private path')), {'kind':'OSError','stage':'replace-managed-files'})

class QualificationBridgeTests(unittest.TestCase):
    def test_stages_override_only_bridge_files(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            base = root / 'base'
            code = base / 'source/home/.native-history/archive/plugin'
            code.mkdir(parents=True)
            source_prefix = (base / 'runtime/0.2.2-rc.5/node_modules/@deepseek-ai').as_uri() + '/'
            (code / 'archive-bridge.mjs').write_text(
                "import './archive-handoff.mjs'\n"
                f"const prefix = '{source_prefix}'\n",
                encoding='utf-8')
            (base / 'source/home/.native-history/archive/manifest.json').write_text('{}', encoding='utf-8')
            (base / 'source/home/.native-history/archive/0.zst').write_bytes(b'x')
            stage = root / 'stage'
            home = stage / 'home'
            home.mkdir(parents=True)
            runtime = stage / 'runtime'
            (runtime / 'node_modules/@deepseek-ai').mkdir(parents=True)
            overrides = stage / 'bridge-overrides'
            overrides.mkdir()
            (overrides / 'archive-handoff.mjs').write_text('export const value = 1\n', encoding='utf-8')
            original = profile_rehearsal.BASE
            profile_rehearsal.BASE = base
            try:
                bridge = profile_rehearsal.stage_bridge(
                    home, runtime, base / 'source/home/.native-history/archive/manifest.json')
            finally:
                profile_rehearsal.BASE = original
            staged = home / '.native-history/archive/plugin/archive-handoff.mjs'
            self.assertTrue(staged.is_file())
            self.assertTrue(bridge.is_file())
            self.assertIn((runtime / 'node_modules/@deepseek-ai').as_uri(), bridge.read_text(encoding='utf-8'))

if __name__ == '__main__':
    unittest.main()
