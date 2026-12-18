import hashlib
import pathlib
import sys
import zipfile

root = pathlib.Path(__file__).resolve().parents[1]
apk = pathlib.Path(sys.argv[1])
expected = '5203223f98758a36bb3a8f66eb1aa3d9890bccbfee45ab58a7e6098003ce0504'
assert hashlib.sha256(apk.read_bytes()).hexdigest() == expected, 'Unexpected APK'
allow = (
    '0.png', '1.png', '2.png', 'bird.png', 'icon.png',
    'assets/esm-D3KpCoxT.js', 'assets/index-CIEeMfPM.css',
    'assets/index-DDMVCfqZ.js', 'assets/web-Buvv7JeX.js',
    'assets/web-CdY11brB.js', 'assets/web-Dk_9ctIl.js',
)
with zipfile.ZipFile(apk) as z:
    for name in allow:
        to = root / 'Smenlo' / 'Web' / name
        to.parent.mkdir(parents=True, exist_ok=True)
        to.write_bytes(z.read('assets/' + name))
