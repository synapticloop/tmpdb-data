# Finishes

A finish is the surface treatment of a part - the knurling on a grip, the
grade printed on the barrel, the threads on a cap. A part asks for one by
naming it:

```json
{ "shape": "cylinder", "dimensions": [ 30.75, 8.0 ], "finish": "knurled-small" }
```

A part can ask for more than one, separated by a comma. The first one that
covers the surface is the pattern, and the rest are drawn on top of it:

```json
{ "shape": "cylinder", "dimensions": [ 9.5, 8.25 ], "finish": "knurled,indicator" }
```

## Adding one of your own

Put a JSON file in the `finish` folder of your own brand:

```
data/pencil/<your brand>/finish/<the name of the finish>.json
```

The name of the file is the name that the parts use to refer to it. A finish
that comes with the project lives in `meta/finish` instead, and a finish that a
brand has added wins over one of the same name from the project.

Run `npm run validate:finishes` to check that everything lines up.

## What a finish is made of

```json
{
	"name": "my-finish",
	"description": "What it looks like.",
	"ignored": false,
	"pattern": [],
	"decoration": []
}
```

A finish has two parts, and it can have either or both.

### pattern

A pattern is a piece of SVG that is repeated over the surface of the part. It
is an array of lines, the first of which is the `<pattern>` element and the
rest of which are the markup inside it:

```json
"pattern": [
	"<pattern id=\"my-finish\" patternUnits=\"userSpaceOnUse\" width=\"8\" height=\"8\">",
	"<path stroke=\"dimgray\" stroke-width=\"1\" d=\"M 4,4 L 8,8\"/>",
	"</pattern>"
]
```

The `id` **has to** be the same as the name of the finish, because that is how
the drawing refers to it. The validator will tell you if it is not.

Two kinds of pattern are used:

- `patternUnits="userSpaceOnUse"` - a fixed size tile that repeats over the
  surface. The width and the height are in SVG units, of which there are five
  to the millimetre.
- `patternUnits="objectBoundingBox"` - drawn once across the whole of the part
  that it is applied to. This is what the grips use.

### decoration

A decoration is a marking that is placed in one particular place on the part,
such as the grade of the lead printed on the barrel. It is a list of
primitives:

```json
"decoration": [
	{
		"type": "rect",
		"x": "10", "y": "-{startHeight}/4",
		"width": "{length}-20", "height": "{startHeight}/2",
		"rx": "3", "ry": "3",
		"stroke-width": "1", "stroke": "black",
		"fill": "{background}"
	},
	{
		"type": "text",
		"x": "{length}/2", "y": "0",
		"text-anchor": "middle", "dominant-baseline": "central",
		"font-family": "sans-serif", "fill": "black",
		"text": "HB"
	}
]
```

The types that are understood are `rect`, `circle`, `line`, `path`, `polygon`,
`text` and `repeat`. They are the SVG elements of the same name, with the
attributes written out in the same way.

The coordinates are relative to the part: **zero is the start of the part along
its length, and zero is the axis of the pencil**, with the positive direction
being downwards as the drawing is.

### The placeholders

The attributes of a decoration can hold placeholders in braces, which are
worked out for the part that the finish is applied to:

| Placeholder | What it is |
| --- | --- |
| `{length}` | the length of the part, in SVG units |
| `{startHeight}` | the height of the start of the part, in SVG units |
| `{endHeight}` | the height of the end of the part, in SVG units |
| `{minHeight}` | the smaller of the start and the end height |
| `{internalOffset}` | the offset of the part from the component, in SVG units |
| `{background}` | the background colour of the part |
| `{colour}` | the fill colour of the part |
| `{index}` | the index of the repetition, inside a repeat |

An attribute that works out to a number can be an expression, so `y` can be
written as `-{startHeight}/4`. An attribute that works out to a colour is used
as it is.

The colour of a part changes with the colour variant, so the two colour
placeholders are worked out for the variant that is being drawn - the 3D
renderer draws the marking again when the variant changes.

There are **five SVG units to the millimetre**, so a part that is 30mm long is
150 units long.

### repeat

Some markings are a row of the same thing - the ribs on a ferrule, or the
threads on a cap. The `repeat` type draws the same primitives again and again,
with `{index}` counting through them:

```json
{
	"type": "repeat",
	"count": 13,
	"skip": [ 0, 6 ],
	"each": [
		{
			"type": "line",
			"x1": "{index}*{length}/13 + {length}/26",
			"y1": "-{startHeight}/2 + 1",
			"x2": "{index}*{length}/13 + {length}/26",
			"y2": "{startHeight}/2 - 1",
			"stroke-width": "1", "stroke": "gray"
		}
	]
}
```

The `count` can be an expression, and `skip` leaves out the repetitions with
those indexes.

## How a finish is drawn

The pattern covers the surface of the part, and the decoration is drawn on top
of it. Both of them are drawn in the same place in the drawing, so a decoration
is laid over the pattern rather than beside it.
