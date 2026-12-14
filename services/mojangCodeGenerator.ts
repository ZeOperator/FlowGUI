import { GuiElement, ElementType, ProjectSettings, McVersion, ModLoader, EventType, ActionType, EventAction } from '../types';
import { atLeast, argbLiteral, getPosCode, itemField, jstr, ScreenRef } from './javaCode';

// Forge / NeoForge generator (official Mojang mappings), Minecraft 1.16.5 - 1.21.x.
// Each flag names one API change; the comment says which Minecraft version introduced it.
// McVersion only offers 1.19.4 / 1.20.4 between releases, so "1.19+" flags are checked against 1.19.4.

const getMojangFlags = (s: ProjectSettings) => {
  const at = (min: McVersion) => atLeast(s.version, min);
  return {
    neoPackages: s.loader === ModLoader.NEOFORGE && at(McVersion.V1_20_4), // net.neoforged.* (NeoForge 20.2+); NeoForge 1.20.1 still used net.minecraftforge.*
    gfx: at(McVersion.V1_20_1),               // GuiGraphics (1.20), else PoseStack + GuiComponent statics
    bgInSuper: at(McVersion.V1_20_4),         // Screen.render() calls renderBackground() itself (1.20.2)
    componentLiteral: at(McVersion.V1_19_4),  // Component.literal (1.19), else new TextComponent
    buttonBuilder: at(McVersion.V1_19_4),     // Button.builder (1.19.3)
    axis: at(McVersion.V1_19_4),              // com.mojang.math.Axis (1.19.3), else com.mojang.math.Vector3f
    soundFactory: at(McVersion.V1_19_4),      // SoundEvent.createVariableRangeEvent (1.19.3), else new SoundEvent
    checkboxBuilder: at(McVersion.V1_20_4),   // Checkbox.builder (1.20.3)
    rlFactory: at(McVersion.V1_21),           // ResourceLocation.fromNamespaceAndPath (1.21), else constructor
    addRenderableWidget: at(McVersion.V1_18_2), // (1.17), else addButton
    setShaderTexture: at(McVersion.V1_18_2),  // RenderSystem.setShaderTexture (1.17), else TextureManager.bind
    poseItemRender: s.version === McVersion.V1_19_4, // only 1.19.4: renderAndDecorateItem(PoseStack, stack, x, y)
    staticScissor: s.version === McVersion.V1_19_4,  // only 1.19.4: GuiComponent.enableScissor
    sendCommand: at(McVersion.V1_19_4),       // player.connection.sendCommand (1.19), else player.chat("/...")
  };
};

const toConstName = (name: string) =>
  name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').toUpperCase();

const toSnake = (name: string) => toConstName(name).toLowerCase();

// Resolve an element's texture to namespace + path. A typed "modid:textures/gui/x.png" is used as-is;
// an uploaded image (data: URL) or a file path becomes MOD_ID:textures/gui/<variable_name>.png.
const resolveTexture = (el: GuiElement): { ns: string | null; path: string; note?: string } => {
  const tp = (el.texturePath ?? '').trim();
  const rl = tp.match(/^([a-z0-9_.-]+):([a-z0-9_./-]+\.png)$/);
  if (rl) return { ns: rl[1], path: rl[2] };
  const plain = tp.match(/^(textures\/[a-z0-9_./-]+\.png)$/);
  if (plain) return { ns: null, path: plain[1] };
  const path = `textures/gui/${toSnake(el.variableName)}.png`;
  return {
    ns: null,
    path,
    note: tp ? `Copy your image to src/main/resources/assets/<modid>/${path}` : `No image set: put a PNG at assets/<modid>/${path}`,
  };
};

const WIDGET_TYPES = [ElementType.BUTTON, ElementType.TEXT_FIELD, ElementType.CHECKBOX, ElementType.SLIDER];

export function generateMojangJavaCode(
  elements: GuiElement[],
  settings: ProjectSettings,
  screens?: ScreenRef[]
): string {
  const f = getMojangFlags(settings);
  const imports = new Set<string>();
  const need = (...classes: string[]) => classes.forEach(c => imports.add(c));
  const I = '        '; // method-body indent

  need('net.minecraft.client.gui.screens.Screen', 'net.minecraft.network.chat.Component');
  const lit = (javaExpr: string) => {
    if (f.componentLiteral) return `Component.literal(${javaExpr})`;
    need('net.minecraft.network.chat.TextComponent');
    return `new TextComponent(${javaExpr})`;
  };

  if (f.gfx) need('net.minecraft.client.gui.GuiGraphics');
  else need('com.mojang.blaze3d.vertex.PoseStack');

  const distPkg = f.neoPackages ? 'net.neoforged.api.distmarker' : 'net.minecraftforge.api.distmarker';
  need(`${distPkg}.Dist`, `${distPkg}.OnlyIn`);

  // ---- Drawing primitives -------------------------------------------------------
  const pose = f.gfx ? 'g.pose()' : 'poseStack';
  const fill = (x1: string, y1: string, x2: string, y2: string, c: string) =>
    f.gfx ? `g.fill(${x1}, ${y1}, ${x2}, ${y2}, ${c});` : `fill(poseStack, ${x1}, ${y1}, ${x2}, ${y2}, ${c});`;
  const gradient = (x1: string, y1: string, x2: string, y2: string, c1: string, c2: string) =>
    f.gfx ? `g.fillGradient(${x1}, ${y1}, ${x2}, ${y2}, ${c1}, ${c2});`
          : `this.fillGradient(poseStack, ${x1}, ${y1}, ${x2}, ${y2}, ${c1}, ${c2});`;
  const text = (s: string, x: string, y: string, c: string, shadow: boolean) => {
    if (f.gfx) return `g.drawString(this.font, ${s}, ${x}, ${y}, ${c}, ${shadow});`;
    return shadow ? `drawString(poseStack, this.font, ${s}, ${x}, ${y}, ${c});`
                  : `this.font.draw(poseStack, ${s}, ${x}, ${y}, ${c});`;
  };
  const tooltip = (s: string) =>
    f.gfx ? `g.renderTooltip(this.font, ${lit(s)}, mouseX, mouseY);`
          : `this.renderTooltip(poseStack, ${lit(s)}, mouseX, mouseY);`;
  const rotate = (deg: number) => {
    if (f.axis) { need('com.mojang.math.Axis'); return `${pose}.mulPose(Axis.ZP.rotationDegrees(${deg}F));`; }
    need('com.mojang.math.Vector3f');
    return `${pose}.mulPose(Vector3f.ZP.rotationDegrees(${deg}F));`;
  };
  const rlExpr = (ns: string, path: string) =>
    f.rlFactory ? `ResourceLocation.fromNamespaceAndPath(${ns}, ${jstr(path)})` : `new ResourceLocation(${ns}, ${jstr(path)})`;

  // ---- Event actions -------------------------------------------------------------
  const eventCode = (action?: EventAction): string => {
    if (!action || !action.type) return '';
    switch (action.type) {
      case ActionType.OPEN_SCREEN: {
        need('net.minecraft.client.Minecraft');
        const target = screens?.find(s => s.id === action.value);
        return `Minecraft.getInstance().setScreen(new ${target?.settings.className || action.value}());`;
      }
      case ActionType.EXECUTE_COMMAND: {
        need('net.minecraft.client.Minecraft');
        const cmd = action.value.startsWith('/') ? action.value.substring(1) : action.value;
        return f.sendCommand
          ? `if (Minecraft.getInstance().player != null) Minecraft.getInstance().player.connection.sendCommand(${jstr(cmd)});`
          : `if (Minecraft.getInstance().player != null) Minecraft.getInstance().player.chat(${jstr('/' + cmd)});`;
      }
      case ActionType.PLAY_SOUND: {
        // Build the event from its id: SoundEvents field names differ from sound ids under Mojang
        // mappings (entity.experience_orb.pickup is EXPERIENCE_ORB_PICKUP), and this also covers modded sounds.
        need('net.minecraft.client.Minecraft', 'net.minecraft.client.resources.sounds.SimpleSoundInstance',
          'net.minecraft.sounds.SoundEvent', 'net.minecraft.resources.ResourceLocation');
        const [ns, path] = action.value.includes(':') ? action.value.split(':', 2) : ['minecraft', action.value];
        const rl = rlExpr(jstr(ns), path);
        const sound = f.soundFactory ? `SoundEvent.createVariableRangeEvent(${rl})` : `new SoundEvent(${rl})`;
        return `Minecraft.getInstance().getSoundManager().play(SimpleSoundInstance.forUI(${sound}, 1.0F));`;
      }
      case ActionType.CUSTOM_CODE:
        return action.value;
    }
    return '';
  };

  // ---- Geometry (always integers; responsive positions wrapped in parentheses) ----
  const geom = (el: GuiElement) => {
    const ex = Math.round(el.x), ey = Math.round(el.y);
    const w = Math.max(0, Math.round(el.width)), h = Math.max(0, Math.round(el.height));
    const x = settings.responsive ? `(${getPosCode(ex, w, settings.screenWidth, true, true)})` : `${ex}`;
    const y = settings.responsive ? `(${getPosCode(ey, h, settings.screenHeight, false, true)})` : `${ey}`;
    const off = (base: string, baseNum: number, d: number) =>
      settings.responsive ? `(${base} + ${d})` : `${baseNum + d}`;
    return {
      x, y, w, h,
      x2: off(x, ex, w), y2: off(y, ey, h),
      cx: off(x, ex, Math.floor(w / 2)), cy: off(y, ey, Math.floor(h / 2)),
      at: (dx: number, dy: number) => [off(x, ex, dx), off(y, ey, dy)] as const,
    };
  };

  // ---- Fields & init -------------------------------------------------------------
  const fields: string[] = [];
  const textureConsts: string[] = [];
  const initLines: string[] = [];
  const addFn = f.addRenderableWidget ? 'addRenderableWidget' : 'addButton';
  let usesModId = false;

  for (const el of elements) {
    const g = geom(el);
    const v = el.variableName;
    switch (el.type) {
      case ElementType.BUTTON: {
        need('net.minecraft.client.gui.components.Button');
        const click = eventCode(el.events?.[EventType.ON_CLICK]);
        const onPress = `button -> {\n${I}    ${click}\n${I}}`;
        const btn = f.buttonBuilder
          ? `Button.builder(${lit(jstr(el.label))}, ${onPress}).bounds(${g.x}, ${g.y}, ${g.w}, ${g.h}).build()`
          : `new Button(${g.x}, ${g.y}, ${g.w}, ${g.h}, ${lit(jstr(el.label))}, ${onPress})`;
        initLines.push(`${I}this.${addFn}(${btn});`);
        if (el.texturePath) initLines.push(`${I}// Button "${v}" has an image in FlowGUI; vanilla Button draws its own sprite. Use ImageButton for a textured button.`);
        break;
      }
      case ElementType.TEXT_FIELD:
        need('net.minecraft.client.gui.components.EditBox');
        fields.push(`    private EditBox ${v};`);
        initLines.push(`${I}this.${v} = new EditBox(this.font, ${g.x}, ${g.y}, ${g.w}, ${g.h}, ${lit(jstr(el.label))});`);
        initLines.push(`${I}this.${addFn}(this.${v});`);
        break;
      case ElementType.CHECKBOX:
        need('net.minecraft.client.gui.components.Checkbox');
        fields.push(`    private Checkbox ${v};`);
        initLines.push(f.checkboxBuilder
          ? `${I}this.${v} = Checkbox.builder(${lit(jstr(el.label))}, this.font).pos(${g.x}, ${g.y}).selected(${!!el.checked}).build();`
          : `${I}this.${v} = new Checkbox(${g.x}, ${g.y}, ${g.w}, ${g.h}, ${lit(jstr(el.label))}, ${!!el.checked});`);
        initLines.push(`${I}this.${addFn}(this.${v});`);
        break;
      case ElementType.SLIDER: {
        need('net.minecraft.client.gui.components.AbstractSliderButton');
        fields.push(`    private AbstractSliderButton ${v};`);
        const min = el.min ?? 0, max = el.max ?? 100;
        const range = max - min || 1;
        const start = Math.max(0, Math.min(1, ((el.value ?? min) - min) / range));
        const msg = lit(`${jstr((el.label ?? '') + ': ')} + Math.round(${min} + this.value * ${range})`);
        initLines.push(`${I}this.${v} = new AbstractSliderButton(${g.x}, ${g.y}, ${g.w}, ${g.h}, ${lit('""')}, ${start}) {
${I}    { this.updateMessage(); }
${I}    @Override protected void updateMessage() { this.setMessage(${msg}); }
${I}    @Override protected void applyValue() { /* value 0..1 in this.value */ }
${I}};`);
        initLines.push(`${I}this.${addFn}(this.${v});`);
        break;
      }
      case ElementType.IMAGE: {
        need('net.minecraft.resources.ResourceLocation', 'com.mojang.blaze3d.systems.RenderSystem');
        const t = resolveTexture(el);
        if (!t.ns) usesModId = true;
        const ns = t.ns ? jstr(t.ns) : 'MOD_ID';
        textureConsts.push(`    private static final ResourceLocation ${toConstName(v)}_TEXTURE = ${rlExpr(ns, t.path)};${t.note ? ' // ' + t.note : ''}`);
        break;
      }
    }
  }

  // ---- Per-element drawing ---------------------------------------------------------
  const bodyBlocks: string[] = [];
  const tooltipBlocks: string[] = [];

  for (const el of elements) {
    const g = geom(el);
    const v = el.variableName;
    const isWidget = WIDGET_TYPES.includes(el.type);
    const out: string[] = [`${I}// ${el.type}: ${v}`];
    const pushes: string[] = [];

    // Hover
    const hover = el.hover?.enabled && el.hover.type !== 'NONE' ? el.hover : undefined;
    if (hover && !isWidget) {
      out.push(`${I}boolean ${v}Hovered = mouseX >= ${g.x} && mouseX < ${g.x2} && mouseY >= ${g.y} && mouseY < ${g.y2};`);
      if (hover.type === 'LIFT' || hover.type === 'SLIDE_RIGHT' || hover.type === 'SCALE') {
        out.push(`${I}${pose}.pushPose();`);
        pushes.push(`${I}${pose}.popPose();`);
        if (hover.type === 'LIFT') out.push(`${I}if (${v}Hovered) ${pose}.translate(0, -${hover.liftAmount ?? 2}, 0);`);
        if (hover.type === 'SLIDE_RIGHT') out.push(`${I}if (${v}Hovered) ${pose}.translate(${hover.slideAmount ?? 2}, 0, 0);`);
        if (hover.type === 'SCALE') {
          const s = hover.scale ?? 1.05;
          out.push(`${I}if (${v}Hovered) {`);
          out.push(`${I}    ${pose}.translate(${g.cx}, ${g.cy}, 0);`);
          out.push(`${I}    ${pose}.scale(${s}F, ${s}F, 1.0F);`);
          out.push(`${I}    ${pose}.translate(-${g.cx}, -${g.cy}, 0);`);
          out.push(`${I}}`);
        }
      } else {
        out.push(`${I}// Hover effect ${hover.type} has no direct vanilla equivalent; use ${v}Hovered to draw it yourself.`);
      }
    }

    // Rotation (around element centre)
    if (el.rotation && el.rotation !== 0 && !isWidget) {
      out.push(`${I}${pose}.pushPose();`);
      out.push(`${I}${pose}.translate(${g.cx}, ${g.cy}, 0);`);
      out.push(`${I}${rotate(el.rotation)}`);
      out.push(`${I}${pose}.translate(-${g.cx}, -${g.cy}, 0);`);
      pushes.push(`${I}${pose}.popPose();`);
    }

    // Shadow
    if (el.shadow?.enabled) {
      const sx = Math.round(el.shadow.xOffset ?? 0), sy = Math.round(el.shadow.yOffset ?? 0);
      const [ax, ay] = g.at(sx, sy);
      const [bx, by] = g.at(g.w + sx, g.h + sy);
      out.push(`${I}${fill(ax, ay, bx, by, argbLiteral(el.shadow.color, 0.5, 0x000000))} // shadow`);
    }

    if (el.backdropBlur && el.backdropBlur > 0) {
      out.push(`${I}// Backdrop blur (${el.backdropBlur}px) needs a custom shader; not generated.`);
    }

    const color = argbLiteral(el.color, el.opacity ?? 1);
    switch (el.type) {
      case ElementType.PANEL:
      case ElementType.SLOT:
        if (el.gradient?.enabled) {
          if (el.gradient.direction === 'horizontal') out.push(`${I}// fillGradient is vertical only; horizontal gradient drawn vertically.`);
          out.push(`${I}${gradient(g.x, g.y, g.x2, g.y2, argbLiteral(el.gradient.startColor, el.opacity ?? 1), argbLiteral(el.gradient.endColor, el.opacity ?? 1))}`);
        } else {
          out.push(`${I}${fill(g.x, g.y, g.x2, g.y2, color)}`);
        }
        break;

      case ElementType.LABEL: {
        const s = jstr(el.label);
        let tx = g.x;
        if (el.textAlign === 'center') tx = `${g.x} + (${g.w} - this.font.width(${s})) / 2`;
        else if (el.textAlign === 'right') tx = `${g.x2} - this.font.width(${s})`;
        out.push(`${I}${text(s, tx, g.y, argbLiteral(el.color, el.opacity ?? 1), el.textShadow !== false)}`);
        break;
      }

      case ElementType.IMAGE: {
        const tex = `${toConstName(v)}_TEXTURE`;
        const fade = (el.opacity ?? 1) < 1 && f.setShaderTexture;
        out.push(`${I}RenderSystem.enableBlend();`);
        if (fade) out.push(`${I}RenderSystem.setShaderColor(1.0F, 1.0F, 1.0F, ${el.opacity}F);`);
        if (f.gfx) {
          out.push(`${I}g.blit(${tex}, ${g.x}, ${g.y}, 0.0F, 0.0F, ${g.w}, ${g.h}, ${g.w}, ${g.h});`);
        } else {
          out.push(f.setShaderTexture ? `${I}RenderSystem.setShaderTexture(0, ${tex});`
                                      : `${I}this.minecraft.getTextureManager().bind(${tex});`);
          out.push(`${I}blit(poseStack, ${g.x}, ${g.y}, 0.0F, 0.0F, ${g.w}, ${g.h}, ${g.w}, ${g.h});`);
        }
        if (fade) out.push(`${I}RenderSystem.setShaderColor(1.0F, 1.0F, 1.0F, 1.0F);`);
        out.push(`${I}RenderSystem.disableBlend();`);
        break;
      }

      case ElementType.ITEM: {
        need('net.minecraft.world.item.ItemStack', 'net.minecraft.world.item.Items');
        const stack = `new ItemStack(Items.${itemField(el.itemId)})`;
        if (f.gfx) out.push(`${I}g.renderItem(${stack}, ${g.x}, ${g.y});`);
        else if (f.poseItemRender) out.push(`${I}this.itemRenderer.renderAndDecorateItem(poseStack, ${stack}, ${g.x}, ${g.y});`);
        else out.push(`${I}this.itemRenderer.renderAndDecorateItem(${stack}, ${g.x}, ${g.y});`);
        break;
      }

      case ElementType.ENTITY: {
        const size = Math.round(Math.min(g.w, g.h) / 2);
        const [fx, fy] = g.at(Math.floor(g.w / 2), g.h - 5);
        out.push(`${I}// Entity "${el.entityType}": supply a LivingEntity (e.g. this.minecraft.player), then uncomment:`);
        if (f.bgInSuper) {
          out.push(`${I}// InventoryScreen.renderEntityInInventoryFollowsMouse(g, ${g.x}, ${g.y}, ${g.x2}, ${g.y2}, ${size}, 0.0625F, mouseX, mouseY, entity);`);
        } else if (f.gfx) {
          out.push(`${I}// InventoryScreen.renderEntityInInventoryFollowsMouse(g, ${fx}, ${fy}, ${size}, (float) (${fx} - mouseX), (float) (${fy} - 50 - mouseY), entity);`);
        } else {
          out.push(`${I}// InventoryScreen.renderEntityInInventory(${fx}, ${fy}, ${size}, (float) (${fx} - mouseX), (float) (${fy} - 50 - mouseY), entity);`);
        }
        break;
      }

      case ElementType.PROGRESS_BAR: {
        const p = Math.min(100, Math.max(0, el.progress ?? 0));
        const barW = Math.round(g.w * p / 100);
        const [bx2] = g.at(barW, 0);
        out.push(`${I}${fill(g.x, g.y, g.x2, g.y2, '0xFF555555')}`);
        out.push(`${I}${fill(g.x, g.y, bx2, g.y2, color)} // ${p}%`);
        break;
      }

      case ElementType.SCROLL_PANEL:
        out.push(`${I}${fill(g.x, g.y, g.x2, g.y2, color)}`);
        if (f.gfx) {
          out.push(`${I}g.enableScissor(${g.x}, ${g.y}, ${g.x2}, ${g.y2});`);
          out.push(`${I}// draw scrollable content here`);
          out.push(`${I}g.disableScissor();`);
        } else if (f.staticScissor) {
          out.push(`${I}enableScissor(${g.x}, ${g.y}, ${g.x2}, ${g.y2});`);
          out.push(`${I}// draw scrollable content here`);
          out.push(`${I}disableScissor();`);
        } else {
          out.push(`${I}// Scissor: RenderSystem.enableScissor(...) takes window pixels on this version; scale by getGuiScale().`);
        }
        break;

      case ElementType.DROPDOWN: {
        const [lx, ly] = g.at(4, Math.max(0, Math.floor((g.h - 8) / 2)));
        const [ax] = g.at(Math.max(0, g.w - 10), 0);
        out.push(`${I}${fill(g.x, g.y, g.x2, g.y2, '0xFF000000')}`);
        out.push(`${I}${text(jstr(el.label), lx, ly, '0xFFFFFFFF', false)}`);
        out.push(`${I}${text('"v"', ax, ly, '0xFFAAAAAA', false)}`);
        out.push(`${I}// Dropdown options: ${(el.options ?? []).join(', ')} (click handling not generated)`);
        break;
      }
    }

    // Border
    if (el.borderWidth && el.borderWidth > 0) {
      const t = Math.round(el.borderWidth);
      const bc = argbLiteral(el.borderColor, 1);
      const [, yb] = g.at(0, g.h - t);
      const [xr] = g.at(g.w - t, 0);
      const [xt] = g.at(t, 0);
      const [, yt] = g.at(0, t);
      out.push(`${I}${fill(g.x, g.y, g.x2, yt, bc)} // border`);
      out.push(`${I}${fill(g.x, yb, g.x2, g.y2, bc)}`);
      out.push(`${I}${fill(g.x, g.y, xt, g.y2, bc)}`);
      out.push(`${I}${fill(xr, g.y, g.x2, g.y2, bc)}`);
    }

    out.push(...pushes.reverse());

    // Widgets draw themselves; only keep their decorations (shadow/border)
    if (out.length > 1) bodyBlocks.push(out.join('\n'));

    if (el.tooltip) {
      tooltipBlocks.push(`${I}if (mouseX >= ${g.x} && mouseX < ${g.x2} && mouseY >= ${g.y} && mouseY < ${g.y2}) {
${I}    ${tooltip(jstr(el.tooltip))}
${I}}`);
    }
  }

  // ---- Assemble ------------------------------------------------------------------
  const body = bodyBlocks.join('\n\n');
  const tips = tooltipBlocks.join('\n');
  let renderMethods: string;

  if (f.bgInSuper) {
    // 1.20.2+: super.render() = renderBackground() + widgets. Draw custom art inside renderBackground
    // so it sits above the dim/blur but below the widgets, and never trigger the blur twice.
    renderMethods = `    @Override
    public void renderBackground(GuiGraphics g, int mouseX, int mouseY, float partialTick) {
        super.renderBackground(g, mouseX, mouseY, partialTick);
${body}
    }

    @Override
    public void render(GuiGraphics g, int mouseX, int mouseY, float partialTick) {
        super.render(g, mouseX, mouseY, partialTick);
${tips}
    }`;
  } else {
    const ctx = f.gfx ? 'g' : 'poseStack';
    const sig = f.gfx ? 'GuiGraphics g' : 'PoseStack poseStack';
    renderMethods = `    @Override
    public void render(${sig}, int mouseX, int mouseY, float partialTick) {
        this.renderBackground(${ctx});
${body}
        super.render(${ctx}, mouseX, mouseY, partialTick); // widgets
${tips}
    }`;
  }

  const header: string[] = [];
  if (settings.loader === ModLoader.NEOFORGE && !f.neoPackages) {
    header.push(settings.version === McVersion.V1_20_1
      ? '// NeoForge 1.20.1 still uses net.minecraftforge.* packages.'
      : `// NeoForge does not exist for ${settings.version}; generated for Forge.`);
  }
  header.push(`// Generated by FlowGUI for ${f.neoPackages ? 'NeoForge' : 'Forge'} ${settings.version} (official Mojang mappings)`);

  const constants: string[] = [];
  if (usesModId) constants.push('    private static final String MOD_ID = "modid"; // TODO: your mod id');
  constants.push(...textureConsts);

  return [
    header.join('\n'),
    [...imports].sort().map(i => `import ${i};`).join('\n'),
    '',
    `@OnlyIn(Dist.CLIENT)\npublic class ${settings.className} extends Screen {`,
    constants.length ? constants.join('\n') + '\n' : '',
    fields.length ? fields.join('\n') + '\n' : '',
    `    public ${settings.className}() {\n        super(${lit(jstr(settings.className))});\n    }`,
    '',
    `    @Override\n    protected void init() {\n        super.init();\n${initLines.join('\n')}\n    }`,
    '',
    renderMethods,
    '}',
    '',
  ].join('\n');
}
