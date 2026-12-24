"""Where the forge keeps things. Everything temporary lives in tools/forge/build (not committed)."""
import os
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.dirname(os.path.dirname(HERE))
WORK=os.environ.get('FORGE_WORK') or os.path.join(HERE,'build');OUT=os.path.join(WORK,'out');RAW=os.path.join(WORK,'raw')
MODELS=os.path.join(ROOT,'assets','dungeon','models');FORGE=os.path.join(WORK,'forge');SCENE=os.path.join(WORK,'scene')
for d in (OUT,RAW,MODELS): os.makedirs(d,exist_ok=True)
