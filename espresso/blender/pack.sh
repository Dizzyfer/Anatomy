#!/bin/bash
# After 90_export.py: Draco-compress the model in place with gltf-transform (npm @gltf-transform/cli@4).
# GT is the gltf-transform binary (default: on the PATH).
set -e
cd "$(dirname "$0")/../assets"
GT=${GT:-gltf-transform}
$GT draco machine.glb machine.draco.glb --method edgebreaker --quantize-position 14
mv machine.draco.glb machine.glb
node -e 'const f=require("fs"),m=JSON.parse(f.readFileSync("manifest.json"));m.glbBytes=f.statSync("machine.glb").size;f.writeFileSync("manifest.json",JSON.stringify(m,null,1))'
ls -la machine.glb studio.hdr manifest.json
