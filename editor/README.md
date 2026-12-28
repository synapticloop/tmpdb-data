# The Pencil Editor

A local web editor for the mechanical pencil data in `data/pencil/<brand>/`.

The editor reads and writes the real JSON files in this repository, validates
them against the data model in `scripts/model`, and previews them with the
project's own renderers - so what you see in the preview is exactly what
`npm run generate-output` will produce.

The 3D renderer (`scripts/renderer/three/`) is in the editor too, so a pencil
can be looked at from the outside while its data is being edited.

## Running it

```bash
cd editor
npm install
npm run dev
```

That starts two processes:

- the API server on <http://localhost:8787>
- the web interface on <http://localhost:5173>

Open <http://localhost:5173>.

For a single production style process, build the frontend and let the API
server serve it:

```bash
cd editor
npm run build
npm run server
```

Then open <http://localhost:8787>.

> The server must be started from the repository root - the renderers read
> their finish definitions from paths relative to the working directory. The
> `npm run` scripts handle this for you.

## What it does

### Editing

Every pencil in `data/pencil` is listed in the sidebar, grouped by brand. The
custom finish files in `data/pencil/<brand>/finish/` are listed alongside the
pencils for that brand.

The form is organised into the same sections as the data:

| Tab | Fields |
| --- | --- |
| Details | brand, model, accuracy, manufacturing dates, mechanism, lead size, weight |
| Colours | colour component, colour variants, the colour map |
| Components | the component tree - parts, internal parts, extras, tapers |
| Front / Back | the end views |
| Features & Sources | the features and where the data came from |
| JSON | the raw document, for anything the form does not cover |

Files are written back with tab indentation and no trailing newline, which
matches the rest of the repository.

### Preview

The preview panel uses the renderers from `scripts/renderer/svg`, so it shows
the real output - the pencil, the 45 degree view, all the variants, and the
technical drawings. Pick a colour variant to see that variant rendered.

The preview is loaded as an image rather than injected into the page, so
nothing in a data file can ever execute in the browser.

The **3D** renderer is the exception. It draws the pencil as a three.js scene
in a canvas, which is the only way to show the pencil as it looks from the
outside rather than as a cross section. It is the same renderer that
`npm run generate-3d` uses, and the colour variants are switched by
re-colouring the scene rather than by building it again.

### Validation

The validation panel shows what is wrong with the current document:

- **Errors** - the data model itself rejects the document, or a required field
  is missing, or a dimension does not match the shape.
- **Warnings** - the document will render, but something is off. A colour that
  is not in the colour map, a `fill` that is a single colour instead of an
  array, a colour component that does not match any component.

The same validation runs when a file is loaded, so the sidebar marks each
pencil with a green or a red dot.

### Output generation

The **Regenerate output** button runs the repository's own output generator
for the brand of the pencil that is open, writing the SVG and PNG files into
`output/` exactly as `npm run generate-output` would.

## The API

The server is a small JSON API.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/meta` | the vocabulary - shapes, component types, materials, finishes |
| `GET` | `/api/tree` | every brand, with its pencils and their validation state |
| `GET` | `/api/pencil?brand=&file=` | one pencil file |
| `PUT` | `/api/pencil` | write a pencil file |
| `POST` | `/api/pencil/new` | create a pencil file |
| `DELETE` | `/api/pencil?brand=&file=` | delete a pencil file |
| `GET` | `/api/finish?brand=&file=` | one custom finish file |
| `PUT` | `/api/finish` | write a custom finish file |
| `DELETE` | `/api/finish?brand=&file=` | delete a custom finish file |
| `POST` | `/api/brand` | create a brand folder |
| `DELETE` | `/api/brand?brand=` | delete a brand folder |
| `POST` | `/api/validate` | validate a document |
| `POST` | `/api/render` | render a document to SVG or to a 3D scene |
| `POST` | `/api/generate` | run the output generator for a brand |

Brand and file names are validated on the server, so a request cannot reach
outside `data/pencil`.

## Layout

```
editor/
├── server/          the API server
│   ├── index.ts       the routes
│   ├── store.ts       reading and writing the data files
│   ├── validator.ts   the data model and the extra rules
│   ├── render.ts      the renderers from scripts/renderer
│   └── vocabulary.ts  the shapes, component types and materials
└── src/             the web interface
    ├── App.tsx        the layout and the state
    ├── api.ts         the API calls
    └── components/    the tree, the form, the preview
```

## Keyboard

| Key | Action |
| --- | --- |
| `Cmd` / `Ctrl` + `S` | save the open file |
