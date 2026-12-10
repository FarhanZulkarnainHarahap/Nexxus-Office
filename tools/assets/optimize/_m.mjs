import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
const d = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(process.argv[2]);
for (const n of d.getRoot().listNodes()) if (n.getMesh()) console.log(n.getName(), n.getMesh().listPrimitives().map((p) => p.getAttribute("POSITION").getCount()));
