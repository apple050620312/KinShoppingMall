from pathlib import Path
import sys,zipfile
p=Path(sys.argv[1]);out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(p) as z:
 for n in z.namelist():
  if n.startswith('assets/game/js/') and n.endswith('.js') or n=='assets/game/resource/test/total_config.json':(out/Path(n).name).write_bytes(z.read(n))
