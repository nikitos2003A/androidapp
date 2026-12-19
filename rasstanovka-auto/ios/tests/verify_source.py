import hashlib
import pathlib
import plistlib
import re
import xml.etree.ElementTree as ET

root = pathlib.Path(__file__).resolve().parents[1]
web = root / 'Smenlo' / 'Web'
checks = {
    '0.png': '2f7f0516b8cb07be4577440e7dfd6df7912b579478565700e744fd62a45bd966',
    '1.png': '615b0b7705ddc19bb7a67a9ddb78722a24c8854d0a5f62396bfb5767467b6450',
    '2.png': '6b0d96c424b84d440a34263d82e174c2ecc16c2556bd0ba1f5331d24b40c7180',
    'assets/esm-D3KpCoxT.js': 'ae9d00a92b9b6c33f1ac1866da5663ca447b9a06cc57e99f730a655ad33bc4fb',
    'assets/index-CIEeMfPM.css': '14f9ace6096368a52fd724ccdd2869e7c0822f2688b696c38caa275a355f6788',
    'assets/index-DDMVCfqZ.js': '1d6ab1892b4db10f358ea3494fb5dd895d346667bfb048d6ee1607d4f4113b38',
    'assets/web-Buvv7JeX.js': '2a6b4ece95da4b7420f01f364abed0f01b459198f390f24a6da0bcd205f55624',
    'assets/web-CdY11brB.js': 'db377d221eb2c97044b1440ea90141d458c7f69106f1473d780e7a784ec62ae2',
    'assets/web-Dk_9ctIl.js': 'f867d6330a2f2159d88ec852e2d2a6a6f7415afc27aa1b5deef4baa725226b22',
    'bird.png': 'ec5321d1759b9e5d06b3653593ba18a41c2dfc1edf706628ffa33062cc98af47',
    'icon.png': '0de3a1e6d6b4a6aef082abbcca54810a81ccfe6c54d56d842912cc4c6f587eb5',
}
for name, expected in checks.items():
    assert hashlib.sha256((web / name).read_bytes()).hexdigest() == expected, name
for rel in re.findall(r'(?:src|href)="/([^"]+)"', (web / 'index.html').read_text()):
    assert (web / rel).is_file(), rel
info = plistlib.loads((root / 'Smenlo' / 'Info.plist').read_bytes())
assert 'CFBundleURLTypes' not in info and info['CFBundleDisplayName'] == 'Расстановка Авто'
ET.parse(root / 'Smenlo.xcodeproj/xcshareddata/xcschemes/Smenlo.xcscheme')
print('Source OK; the original JavaScript, CSS, and image assets are unchanged.')
