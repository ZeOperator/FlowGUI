# FlowGUI - Minecraft GUI Designer

![FlowGUI Banner](https://github.com/FlowAppsTeam/FlowGUI/raw/main/icon.png)

FlowGUI is a powerful visual editor for creating and designing Minecraft modding GUIs with an intuitive drag-and-drop interface. It generates the Java screen class for Forge, NeoForge, Fabric and Quilt.

## ✨ Features

- 🎨 **Visual Editor**: Intuitive drag-and-drop interface for designing Minecraft GUIs
- ⚡ **Real-time Preview**: See your GUI changes instantly
- 🧩 **Component Library**: Wide range of Minecraft UI components
- 🎯 **Responsive Design**: Design GUIs that work across different screen sizes
- 🤖 **AI-Powered Assistance**: Get smart suggestions and code completions
- 📦 **Multi-Screen Support**: Manage multiple GUI screens in a single project
- 🛠 **Loader Support**: Forge, NeoForge, Fabric and Quilt, Minecraft 1.18.2 to 1.21
- 📝 **Custom Styling**: Fine-tune every aspect of your GUI elements
- 🔄 **Version Control Ready**: Clean, maintainable code output

## 🚀 Getting Started

### Download the Latest Release

1. Go to the [Releases](https://github.com/FlowAppsTeam/FlowGUI/releases) page
2. Download the latest version for your operating system
3. Run the application

## 🖥️ Project Structure

```
FlowGUI/
├── components/         # React components
│   ├── Canvas.tsx     # Main canvas for GUI design
│   ├── Inspector.tsx  # Property inspector
│   ├── Sidebar.tsx    # Component library
│   └── ...
├── services/          # Business logic
│   ├── codeGenerator.ts # Code generation logic
│   └── geminiService.ts # AI integration
├── public/            # Static assets
├── App.tsx            # Main application component
└── main.js            # Electron entry point
```

## 🛠 Usage

1. **Create a New Screen**: Click the "+" button to add a new GUI screen
2. **Add Components**: Drag and drop components from the sidebar
3. **Customize Properties**: Select any element to edit its properties
4. **Preview**: Toggle preview mode to see how your GUI will look in-game
5. **Generate Code**: Click the "Generate Code" button to get the Java code
6. **Export**: Save your project or export the generated code

## Generated code

Every loader gets the same class, written in official Mojang names (`GuiGraphics`, `Component`, `EditBox`, ...); see [docs/adr/0001](docs/adr/0001-mojang-names-only.md). Fabric and Quilt projects must build with Mojang mappings: `mappings loom.officialMojangMappings()` in `build.gradle`.

Versions: 1.18.2, 1.19.4, 1.20.1, 1.20.4 and 1.21. NeoForge starts at 1.20.1. Set the **Mod ID** and **Package** in Project Settings; the generated file starts with your `package` line and uses your mod id for images.

The all-elements test screen (`npm run samples`) compiles against:

| Loader | Minecraft | Built with |
|---|---|---|
| Forge | 1.20.1 | 47.4.10 |
| Forge | 1.20.4 | 49.2.13 |
| NeoForge | 1.21.1 (pick "1.21") | 21.1.176 |
| Forge | 1.19.4 | 45.4.5 |
| Forge | 1.18.2 | 40.3.12 |
| Fabric | 1.21.1 (pick "1.21") | Loom, Mojang mappings |

On Forge 1.20.1 and NeoForge 1.21.1 both layouts were also opened in `runClient`: they render without errors, images keep their transparency, panels sit behind widgets, and tooltips draw on top.

The runClient test also loads a world and opens the screen again, so the Entity element is drawn there (it needs a world, and draws nothing on the title screen).

`npm run check` runs the asserts for saved files, undo history, target rules and element appearance.

### Preview and game

The preview draws what the generated code draws: `services/appearance.ts` decides it for both. Buttons, image buttons, input fields, checkboxes, sliders and dropdowns are vanilla widgets, drawn the vanilla way; only their position, size, text and shadow (and an image button's image) come from your design. A Dropdown exports as a vanilla `CycleButton` that shows "Label: option" and steps through the options on each click. An image button is a vanilla button with its image drawn on top.

Known gaps:

- **Unexportable effects**: rounded corners, backdrop blur, glow and brightness on hover, the Modern and Mono fonts, horizontal gradients and shadow blur. The game cannot draw them, so the preview leaves them out and the Inspector marks them "won't export".
- **Items and entities in the preview**: drawn as stand-ins, because the editor has no game assets.
- **On Change events**: can be set on checkboxes, sliders and input fields, but are not generated.
- **Uploaded images**: referenced as `MOD_ID:textures/gui/<name>.png`. Copy the PNG to the path the generated comment gives.
- **Responsive layout**: each element is anchored on its own (left, center or right third of the design). Elements inside a panel do not follow the panel, and on a window smaller than the design size, elements anchored to different thirds can overlap.

## 🤖 AI Features

FlowGUI includes AI-powered features to enhance your workflow:

- **Smart Suggestions**: Get component recommendations based on your design
- **Code Optimization**: Let AI suggest improvements to your GUI code
- **Natural Language**: Describe what you want in plain English and let AI help build it


## 📄 License

This project is licensed under the MIT License.

## 🤝 Contributing

Contributions are welcome! Please follow the standard GitHub workflow for submitting pull requests.

## 📧 Contact

For support or questions, please open an issue on our [GitHub repository](https://github.com/FlowAppsTeam/FlowGUI).

## 📊 Stats

![GitHub stars](https://img.shields.io/github/stars/FlowAppsTeam/FlowGUI?style=social)
![GitHub forks](https://img.shields.io/github/forks/FlowAppsTeam/FlowGUI?style=social)
![GitHub license](https://img.shields.io/github/license/FlowAppsTeam/FlowGUI)

---

Made with ❤️ by the FlowApps Team
