# 3D models

Put your own `.glb` files in this folder. The page can turn, zoom and light them for you.

## Add a model to a project

1. Export the model as **`.glb`** (one file, textures inside). Blender: File, Export, glTF 2.0, format "glTF Binary".
2. Copy it here, for example `models/my-model.glb`.
3. Open `projects.js` and add one line to the project:

   ```js
   model: "models/my-model.glb",
   ```

4. Leave out `demo` for that project. If both are there, the demo is shown.

`chest.glb` is a working example. Try it with `model: "models/chest.glb"`.

## Good to know

- Any size works. The model is scaled to fit and placed on a base.
- If the file has animations, the first one plays in a loop.
- Keep files under about 5 MB so the page stays fast on phones.
- Draco, Meshopt and KTX2 compression are not supported. Export without compression.
- Only use models you made or are allowed to share.
