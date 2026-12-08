"""Verify two APKs are compatible for an in-place Android package upgrade.

This does not install APKs or prove that application data survives an update.
"""
import argparse
import re
import subprocess
from pathlib import Path


def metadata(badging, signature):
    package = re.search(r"^package: name='([^']+)' versionCode='(\d+)'", badging, re.M)
    certs = re.findall(r"^Signer #\d+ certificate SHA-256 digest: ([0-9a-fA-F]{64})\s*$", signature, re.M)
    if not package or len(certs) != 1:
        raise ValueError("Expected package/version and exactly one verified certificate")
    return package[1], int(package[2]), certs[0].lower()


def compatible(old, new):
    if old[0] != new[0] or new[0] != "app.sytopro.mobile":
        raise ValueError("Package identity differs")
    if old[2] != new[2]:
        raise ValueError("Signing certificates differ")
    if new[1] <= old[1]:
        raise ValueError("New versionCode must be greater")
    return True


def inspect(apk, tools):
    def run(*cmd):
        return subprocess.check_output(cmd, text=True, stderr=subprocess.STDOUT)
    return metadata(run(str(tools / "aapt2"), "dump", "badging", str(apk)),
                    run(str(tools / "apksigner"), "verify", "--print-certs", str(apk)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("old", type=Path)
    parser.add_argument("new", type=Path)
    parser.add_argument("--tools", type=Path, required=True)
    args = parser.parse_args()
    old, new = inspect(args.old, args.tools), inspect(args.new, args.tools)
    compatible(old, new)
    print(f"Verified package/signature/version preflight: {old[0]} {old[1]} -> {new[1]}")
    print("Physical installation and data preservation are not established by this check.")
