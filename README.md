# Kyzbac portfolio

Static site for GitHub Pages. No build step: edit a file, commit, done.

## Add or change a project

Open `projects.js`, copy one `{ ... }` block, change the text, save. The page builds itself from this list. The first six projects also get a room in the opening scene.

| Field | Meaning |
| --- | --- |
| `category` | `"gameplay"`, `"systems"` or `"tools"` |
| `preview` | `{ type: "video", url: "https://streamable.com/..." }` or `{ type: "image", url: "images/my-picture.png" }`. Leave `url` empty if there is nothing to show |
| `projectUrl` | Link to the project, or `""` |
| `color` | Optional. Background of the section, for example `"#ffcb2e"` |
| `model` | Optional. Your own 3D model, for example `"models/my-model.glb"`, see `models/README.md` |
| `demo` | Optional. `"quickcomplete"`, `"combat"`, `"dungeon"`, `"npc"`, `"customizer"` or `"inventory"` |

A section shows the first of these it finds: `demo`, `model`, `preview`.

## Other settings

| File | What it changes |
| --- | --- |
| `site-config.js` | Email and contact links |
| `pricing-config.js` | Packages and prices |
| `reviews-config.js` | Address and public key of the review database. Never put a `service_role` key there |

Reviews are approved in the Supabase Table Editor. New ones stay hidden until then.

three.js, supabase-js and the fonts are in `lib/` and `fonts/` with their licences.
