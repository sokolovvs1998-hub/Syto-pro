import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("upgrade", Path(__file__).resolve().parents[1] / "scripts/check-apk-upgrade.py")
upgrade = importlib.util.module_from_spec(spec)
spec.loader.exec_module(upgrade)


class UpgradeTest(unittest.TestCase):
    def test_metadata(self):
        self.assertEqual(upgrade.metadata("package: name='app.sytopro.mobile' versionCode='8' versionName='0.8.0'", "Signer #1 certificate SHA-256 digest: " + "A" * 64),
                         ("app.sytopro.mobile", 8, "a" * 64))
        with self.assertRaises(ValueError):
            upgrade.metadata("package: name='app.sytopro.mobile' versionCode='8'", "")

    def test_upgrade(self):
        old = ("app.sytopro.mobile", 8, "a" * 64)
        self.assertTrue(upgrade.compatible(old, ("app.sytopro.mobile", 9, "a" * 64)))
        for new in [("app.sytopro.mobile", 9, "b" * 64), ("app.sytopro.mobile", 8, "a" * 64), ("other", 9, "a" * 64)]:
            with self.assertRaises(ValueError):
                upgrade.compatible(old, new)


if __name__ == "__main__":
    unittest.main()
