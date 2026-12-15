# FlowGUI

A visual editor for Minecraft mod screens that writes the Java class for each screen you design.

## Language

### Designing

**Screen**:
One GUI being designed: its elements and its settings. Each screen becomes one Java class.
_Avoid_: GUI, page, project, tab

**Element**:
One thing placed on a screen, such as a panel, label, image or button.
_Avoid_: component, control

**Widget**:
An element that Minecraft draws and handles input for itself: button, image button, text field, checkbox, slider, dropdown. Only its position, size, text, shadow and (for an image button) image come from the screen's design.
_Avoid_: control

**Preview**:
The editor's drawing of a screen. The game is the reference: when the preview and the game disagree, the preview is wrong.
_Avoid_: canvas render, mockup

**Unexportable effect**:
A style the editor offers that the game cannot draw: rounded corners, backdrop blur, glow or brightness on hover, the Modern and Mono fonts, horizontal gradients and shadow blur. The preview leaves it out and the Inspector marks it "won't export".
_Avoid_: unsupported feature

**Session state**:
What exists only while the app is open: undo history and the clipboard. It is never saved with a screen.
_Avoid_: history file

### Generating

**Loader**:
The mod platform the generated code is for: Forge, NeoForge, Fabric or Quilt. Quilt gets the same code as Fabric.
_Avoid_: platform, framework

**Target**:
A loader and Minecraft version pair that a screen is generated for, such as Forge 1.20.1. Not every pair exists: NeoForge starts at 1.20.1.
_Avoid_: environment, platform

**Mod ID**:
The id of the mod the screen belongs to. Generated code uses it to find the screen's images in that mod's assets.
_Avoid_: namespace, modid constant

**Mojang names**:
Minecraft's official class and method names (`GuiGraphics`, `Component`, `EditBox`). All generated code uses them, for every loader.
_Avoid_: mojmap, official mappings, Yarn names

**Responsive layout**:
Generated positions that follow the window size by anchoring each element to the left, center or right third of the screen it was designed on.
_Avoid_: adaptive resolution, auto-scale
