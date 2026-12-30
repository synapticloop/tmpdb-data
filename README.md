# The Mechanical Pencil Database - Data

The primary idea of this repository is to record the technical details of 
mechanical pencils (including clutch pencils and leadholders) for posterity. 

The data of the pencil in itself should be enough, however included in this 
repository are renderers that will parse this data and output various formats.

The base output format is SVG which can then be used to generate other 
formats, for example 

 - The svg file is used to generate a png file.
 - The png file is then included in a pdf file.

The SVG renderings are included in this repository.  The other output formats - 
the PNG, the PDF and the 3D scenes - are generated from the SVG files but are 
not committed, because they grow with the list of pencils and would make the 
repository too large and unwieldly.

Despite the rendered outputs, the primary goal os to capture the data that the 
pencil comprises. 

**NOTE:** Since the base output is SVG the JSON data also contains content which 
is applicable to the SVG rendering output (and some others), which is 
then mixing up the technical pencil data with display data - this is 
unfortunate but a design decision.

## Pencil definitions that are included in this repository

_(To regenerate the list - and this `README.md` file, run `npm run generate-readme` from the root of the project.)_


| Brand | Name | Model # | Lead Size<br />_(mm)_ | # Variants<br />_(colours / patterns)_ | Accuracy |
| ---: | :--- | :--- | ---: | ---: | :--- |
| **Alvin** | **DA** | TECH | 2.0 | 3 | high |
| **Alvin** | **PRO-MATIC** | MC5 | 2.0 | 1 | high |
| **BIC** | **Criterium** | LUXE | 2.0 | 3 | high |
| **Daiso** | **2mm Mechanical Pencil** | unknown | 2.0 | 2 | high |
| **Flair** | **Tri-o** |  | 2.0 | 5 | high |
| **Fueki** | **Architectural Mechanical Pencil** | SP20 | 2.0 | 4 | medium |
| **Fueki** | **Mechanical Pencil Hard Type** | SPG20 | 2.0 | 2 | high |
| **Hapila** | **2mm mechanical pencil** | SPSHHB | 2.0 | 2 | high |
| **ito-ya** | **Wooden Sharp Pencil** | WSP | 2.0 | 4 | high |
| **Kita Boshi** | **Adult Pencil** | OTP-580 | 2.0 | 4 | high |
| **Koh-i-Noor** | **TECHNIGRAPH** | 5611 | 2.0 | 7 | low |
| **Küelox** | **3308** | 3308 | 2.0 | 1 | high |
| **M &amp; G** | **Easy Come Easy Go!** | amp-35601 | 2.0 | 3 | high |
| **Mitsubishi** | **uni** | MH-500 | 2.0 | 1 | high |
| **Mr. Pen** | **2.0** | 2.0 | 2.0 | 1 | high |
| **OHTO** | **Sharp Pencil** | APS-280E | 0.5 | 5 | medium |
| **OHTO** | **Sharp Pencil 2.0** | APS-680E | 2.0 | 6 | high |
| **OHTO** | **Wooden Pencil** | WN03-SP20 | 2.0 | 5 | high |
| **OHTO** | **Wooden Sharp** | WN01-SP5 | 0.5 | 5 | medium |
| **Pacific Arc** | **COLLEGIATE** | H-1301 | 2.0 | 2 | high |
| **Pacific Arc** | **Premium** | H-1309 | 2.0 | 2 | high |
| **Pacific Arc** | **TECH PRO** | H-1305 | 2.0 | 5 | high |
| **Redcircle** | **600** | 600 | 2.0 | 3 | high |
| **rOtring** | **Tikky** | TK12 | 0.5 | 10 | high |
| **rOtring** | **Tikky** | TK12 | 0.7 | 15 | high |
| **Staedtler** | **925** | 35/25-20 | 2.0 | 3 | high |
| **Staedtler** | **Mars Technico** | 780c | 2.0 | 2 | high |
| **STUDMARK** | **3750** | 3750 | 2.0 | 1 | high |
| **Takumi** | **Marking Pencil** | 7808 | 2.0 | 8 | high |
| **Unbranded** | **Metal Black** | unknown | 2.0 | 1 | high |
| **Unbranded** | **Plastic Black (manomano.co.uk)** | unknown | 2.0 | 1 | high |
| **Unbranded** | **Plastic Blue** | unknown | 2.0 | 1 | high |
| | | **32 Pencils** | | **118 Variants**<br />_(colours / patterns)_  | |




---

_`[Rendered with MDReadmeRenderer]`_

---



## Individual pencil's overview

### Accuracy Designations

#### low

 - Where any one of these things are true.
 - Physical pencil not present for measurement
 - Measurements of the pencil were not taken with a precision tool, and may have been estimated from supplied images.
 - The overall look of the pencil and the relative dimensions should be within reasonable and relative bounds.
 - The pencil may be based on a third party branded model that is identical to the original.
 - It is unlikely that internal measurements have any level of relative accuracy, and, where supplied have been estimated.
 - There may be a low level of accuracy of the colours of the pencil's parts.

#### medium

 - Where any one of these things are true.
 - Physical pencil present, however no precision measurement tool was used.
 - Physical pencil not present and image used for measurements, an accurate measuring scale is included with the image.
 - Not all pencil measurements were taken with a precision tool, (especially where there are internal components which access could not be gained).
 - External measurements may have been accurately measured, however internal components may not have been measured.
 - The pencil may be based on a first/third party branded model that is identical to the original.
 - The accuracy of the colours of the pencil's parts may not be reflected by the rendered images.

#### high

 - Where all of these things are true (with caveats).
 - Physical pencil used for measurements, or physical pencil not present, but source technical documents used for measurements.
 - Pencil measurements taken with a high precision tool.
 - Internal measurements may not be available due to disassembly challenges.
 - The accuracy of the colours of the pencil's parts may not be reflected by the rendered images.

#### unknown

 - The accuracy level for this mechanical pencil could not be determined.
 - The accuracy of the colours of the pencil's parts may not be reflected by the rendered images.


# Technical Details



## Directory structure

- `/data/` - for mechanical pencil data
- `/documentation/` - for documentation output, or written
- `/meta/` - directory for meta information about the generation of pencils
- `/meta/finish/` - the finish definitions that come with the project, see the 
  [finish readme](./meta/finish/README.md) - a finish of your own goes in 
  `/data/pencil/<brand>/finish/`
- `/scripts/` - scripts for running the various generators
- `/editor/` - a local web editor for the pencil data in `/data/pencil/`, see 
  the [editor readme](./editor/README.md) - run it with `npm run editor` from 
  the root of the project


- `/output/` - For generated files, the subdirectories are named for the output 
  file format type and will have subdirectories beneath it that are more 
  descriptive of 
  what the output contains: **NOTE:** '`This directory is designed to be 
  transient`' and can be deleted without side effects, this can be 
  re-generated by the renderer at any time.  The SVG files are the committed 
  output, the other formats are generated from them and are not committed: 
  - `/output/svg/` - Generated vector (SVG) files - **committed** 
  - `/output/png/` - Generated PNG files - generated from the SVG files, not 
    committed 
  - `/output/pdf/` - Generated document (PDF) files - generated from the PNG 
    files, not committed 
  - `/output/three/` - Generated 3D (three.js) scenes and the viewer page - not 
    committed 
  - `/output/assembly/` - Generated 3D scenes that can be pulled apart and 
    put back together, and the page that does it - not committed 


## The 3D renderer

The SVG renderer draws the pencil as a cross section, which is what makes it 
good at showing the internal parts, but it is not what the pencil looks like.  
The 3D renderer (`/scripts/renderer/three/`) builds the same pencil as a 
[three.js](https://threejs.org/) scene instead - an outside view of the pencil 
as it really looks.

Generate it with

```bash
npm run generate-3d
```

which writes to `/output/three/`:

 - `manifest.json` - the list of the pencils and the finishes that they use
 - `scene-<brand>-<name>.json` - the three.js scene of a single pencil
 - `index.html` - a page that lists every pencil and lets you look at it

`npm run generate-all` writes this as well as the SVG and the PNG files, so 
that one command brings the whole output up to date.

The scenes are plain three.js JSON, so anything that speaks three.js can read 
them, not only the page that comes with them.  The colours are kept out of the 
geometry, so a single scene can be re-coloured in the browser without building 
it again.

The same renderer is in the [editor](./editor/README.md) - pick **3D** in the 
preview panel to see a pencil in 3D while you edit it.

**NOTE:** the 3D render is an illustration, not a CAD drawing.  It is an outside 
view only, so the internal parts of the pencil - the lead, the mechanism and 
the plug - are not drawn at all.  Hexagonal and octagonal parts are flat 
shaded, so that the flats show, and a finish is wrapped onto the barrel 
rather than projected onto it, so it comes out slightly compressed.


## The assembly renderer

The assembly renderer (`/scripts/renderer/assembly/`) is a renderer of its own 
that builds on the 3D renderer without changing it.  It takes the outside view 
that the 3D renderer makes and adds to it everything that cannot be seen from 
the outside - the parts inside each component, the components that have nothing 
on the outside at all, and the lead - and describes the pencil as a 
list of pieces that can be pulled apart along its axis and put back together 
one at a time.

Generate it with

```bash
npm run generate-assembly
```

which writes to `/output/assembly/`:

 - `manifest.json` - the list of the pencils, the pieces that each one is made 
   of and the finishes that they use
 - `scene-<brand>-<name>.json` - the three.js scene of a single pencil, with 
   the pieces and how far each one moves written into it
 - `index.html` - a page that puts any of the pencils together, or pulls it 
   apart

`npm run generate-all` writes this as well, or `npm run generate-assembly` on 
its own.  The page fetches its scenes, so it has to be served over HTTP rather 
than opened as a file:

```bash
python3 -m http.server --directory output/assembly
```

**assemble** puts the pencil together piece by piece, with the camera 
following the pieces that are moving; **explode** pulls it apart; the slider 
moves it to any point in between.  Pressing **assemble** on a pencil that is 
already together pulls it apart first, and the other way around.

**horizontal** lays the pencil along the page with the pieces staggered above 
and below it, so that each one slides in to the centre line and then comes 
along the pencil to its place; the lead stays in line with the pencil and 
goes into the front of it.  **upright** is the same thing with the 
pencil standing on its tail and the pieces to either side of it.  **in line** 
lays the pieces out in a line along the pencil, as the 3D renderer shows it.

The pieces come from the data: each visible component with the parts inside it 
is one piece, a run of components that have nothing on the outside is one 
piece, and then the lead.  The parts inside a component are laid 
out the way the exploded SVG renderer draws them.  When the pencil is put 
together the inner parts are not drawn, so what is left is the outside view of 
the 3D renderer with the end of the lead showing at the front.

The parts that are cylinders or hexagonal bars are drawn as tubes with a wall 
rather than as solid bars, on the outside of the pencil as well as inside it, 
so that the pieces look hollow when the pencil is pulled apart.  The wall is a 
quarter of the radius of the part, so that even the thinnest parts have a bore 
that can be seen into.  The lead and the cap are left solid, and so are the 
cones and the octagonal parts.  A part can say which it is in the data, with 
a `solidity` of "hollow" or "solid", and that is what decides it - a part of 
the cap can be hollow, and a part that would be a tube can be solid.  The two 
ends of the pencil keep the holes that 
the lead and the plug come through: where the 3D renderer cuts a hole into the 
end of the pencil, the tube has a wall as deep as that hole with the hole 
through it, so that the pencil looks the same from its ends once it is put 
together.  The hole in the cap is left empty: the `back` piece of the data is 
the opening that the plug of the pencil comes through, and nothing is drawn 
for it.

The line at a join is left out as well, the same way that the 2D drawing 
leaves it out.  The `joined` field of a part says which side of it is joined 
to the part next to it, and the edge of the part is left out on that side.

**NOTE:** the lead is drawn with the width that the data gives it.  The 
length that the data gives it is a placeholder, so it is not a measurement: 
the lead is drawn half as long as the pencil and is pushed into the front of 
it, so that 3 mm of it sticks out.  A pencil whose 
data has no parts in it - the Flair Tri-o is one - has nothing to pull apart, 
and the page turns the assembly controls off for it.


## Examples

### OHTO Sharp Pencil 2.0

For the file `/data/ohto/sharp-pencil-aps-680e-2.0.json`, one of the SVG files 
that is generated.

![OHTO Sharp Pencil 2.0 SVG rendering](./output/svg/technical/ohto/sharp-pencil-aps-680e-2.0.svg)

and colour variants too - one for each colour

<img src="./output/svg/technical/ohto/sharp-pencil-aps-680e-2.0-colour-black.svg">

<img src="./output/svg/technical/ohto/sharp-pencil-aps-680e-2.0-colour-blue.svg">

<img src="./output/svg/technical/ohto/sharp-pencil-aps-680e-2.0-colour-green.svg">

<img src="./output/svg/technical/ohto/sharp-pencil-aps-680e-2.0-colour-burgundy.svg">

<img src="./output/svg/technical/ohto/sharp-pencil-aps-680e-2.0-colour-natural.svg">

<img src="./output/svg/technical/ohto/sharp-pencil-aps-680e-2.0-colour-yellow.svg">

### Additional output files

For the file `/data/mitsubishi/uni-mh-500-2.0.json`, examples of some of the 
output renderings.

#### Technical Component Renderer

<img src="./output/svg/technical/alvin/da-tech-2.0-colour-green.svg">

#### Technical Exploded Renderer

<img src="./output/svg/technical/alvin/da-tech-2.0-exploded-colour-red.svg">

#### Technical Grouped Renderer

<img src="./output/svg/technical/alvin/da-tech-2.0-grouped.svg">

### Technical Renderer

<img src="./output/svg/technical/alvin/da-tech-2.0.svg">

#### Pencil Renderer

<img src="./output/svg/pencil/alvin/da-tech-2.0-colour-white.svg">

#### Pencil 45 Renderer

<img src="./output/svg/pencil/alvin/da-tech-2.0-colour-green-45.svg">

#### All variants

<img src="./output/svg/pencil/alvin/da-tech-2.0-all-variants.svg">


## Updating CustomVector Images

All (or at least most) vector based images were made with 
[Provector](https://provector.app) which is an online and free Vector 
editing webapp.


The Saved File is a `.json` file which is stored in the 
`documentation/provector/vectors/` directory.  The export of the images are saved in 
the `documentation/provector/images` directory.

