from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(__file__).parent
with ZipFile(root / 'cool-zone-attendance-1.0.0.zip', 'w', ZIP_DEFLATED) as z:
    for path in sorted((root / 'cool-zone-attendance').rglob('*')):
        if path.is_file(): z.write(path, path.relative_to(root))
print(root / 'cool-zone-attendance-1.0.0.zip')
