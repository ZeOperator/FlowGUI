import { GuiElement, ElementType, ProjectSettings, McVersion, ModLoader, EventType, ActionType, EventAction } from '../types';
import { getPosCode, hex, itemField, jstr, ScreenRef } from './javaCode';
import { resolveAppearance, UNEXPORTABLE_LABEL } from './appearance';
import { atLeast } from './target';

// Writes one Screen class in Mojang names for every loader (docs/adr/0001), Minecraft 1.18.2 - 1.21.x.
// Each flag names one API change; the comment says which Minecraft version introduced it.
// McVersion only offers 1.19.4 / 1.20.4 between releases, so "1.19+" flags are checked against 1.19.4.

const getFlags = (s: ProjectSettings) => {
  const at = (min: McVersion) => atLeast(s.version, min);
  return {
    fabric: s.loader === ModLoader.FABRIC || s.loader === ModLoader.QUILT,
    neoPackages: s.loader === ModLoader.NEOFORGE && at(McVersion.V1_20_4), // net.neoforged.* (NeoForge 20.2+); NeoForge 1.20.1 still used net.minecraftforge.*
    gfx: at(McVersion.V1_20_1),               // GuiGraphics (1.20), else PoseStack + GuiComponent statics
    bgInSuper: at(McVersion.V1_20_4),         // Screen.render() calls renderBackground() itself (1.20.2)
    componentLiteral: at(McVersion.V1_19_4),  // Component.literal (1.19), else new TextComponent
    buttonBuilder: at(McVersion.V1_19_4),     // Button.builder (1.19.3)
    axis: at(McVersion.V1_19_4),              // com.mojang.math.Axis (1.19.3), else com.mojang.math.Vector3f
    soundFactory: at(McVersion.V1_19_4),      // SoundEvent.createVariableRangeEvent (1.19.3), else new SoundEvent
    checkboxBuilder: at(McVersion.V1_20_4),   // Checkbox.builder (1.20.3)
    rlFactory: at(McVersion.V1_21),           // ResourceLocation.fromNamespaceAndPath (1.21), else constructor
    poseItemRender: s.version === McVersion.V1_19_4, // only 1.19.4: renderAndDecorateItem(PoseStack, stack, x, y)
    poseEntityRender: s.version === McVersion.V1_19_4, // only 1.19.4: renderEntityInInventoryFollowsMouse(PoseStack, ...)
    staticScissor: s.version === McVersion.V1_19_4,  // only 1.19.4: GuiComponent.enableScissor
    sendCommand: at(McVersion.V1_19_4),       // player.connection.sendCommand (1.19), else player.chat("/...")
  };
};

const toConstName = (name: string) =>
  name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').toUpperCase();

const toSnake = (name: string) => toConstName(name).toLowerCase();

// Resolve an element's texture to namespace + path. A typed "modid:textures/gui/x.png" is used as-is;
// an uploaded image (data: URL) or a file path becomes MOD_ID:textures/gui/<variable_name>.png.
const resolveTexture = (el: GuiElement, modId: string): { ns: string | null; path: string; note?: string } => {
  const tp = (el.texturePath ?? '').trim();
  const rl = tp.match(/^([a-z0-9_.-]+):([a-z0-9_./-]+\.png)$/);
  if (rl) return { ns: rl[1], path: rl[2] };
  const plain = tp.match(/^(textures\/[a-z0-9_./-]+\.png)$/);
  if (plain) return { ns: null, path: plain[1] };
  const path = `textures/gui/${toSnake(el.variableName)}.png`;
  return {
    ns: null,
    path,
    note: tp ? `Copy your image to src/main/resources/assets/${modId}/${path}` : `No image set: put a PNG at assets/${modId}/${path}`,
  };
};

export function generateJavaCode(
  elements: GuiElement[],
  settings: ProjectSettings,
  screens?: ScreenRef[]
): string {
  const f = getFlags(settings);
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

  if (f.fabric) {
    need('net.fabricmc.api.EnvType', 'net.fabricmc.api.Environment');
  } else {
    const distPkg = f.neoPackages ? 'net.neoforged.api.distmarker' : 'net.minecraftforge.api.distmarker';
    need(`${distPkg}.Dist`, `${distPkg}.OnlyIn`);
  }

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

  type Geom = ReturnType<typeof geom>;

  // ---- Textures ------------------------------------------------------------------
  const textureConsts: string[] = [];
  let usesModId = false;
  const textureConst = (el: GuiElement) => {
    need('net.minecraft.resources.ResourceLocation', 'com.mojang.blaze3d.systems.RenderSystem');
    const t = resolveTexture(el, settings.modId);
    if (!t.ns) usesModId = true;
    const name = `${toConstName(el.variableName)}_TEXTURE`;
    textureConsts.push(`    private static final ResourceLocation ${name} = ${rlExpr(t.ns ? jstr(t.ns) : 'MOD_ID', t.path)};${t.note ? ' // ' + t.note : ''}`);
    return name;
  };
  // Stretches the whole texture over the box; opacity below 1 fades it.
  const blit = (tex: string, g: Geom, opacity: number): string[] => {
    const out = [`${I}RenderSystem.enableBlend();`];
    if (opacity < 1) out.push(`${I}RenderSystem.setShaderColor(1.0F, 1.0F, 1.0F, ${opacity}F);`);
    if (f.gfx) out.push(`${I}g.blit(${tex}, ${g.x}, ${g.y}, 0.0F, 0.0F, ${g.w}, ${g.h}, ${g.w}, ${g.h});`);
    else out.push(`${I}RenderSystem.setShaderTexture(0, ${tex});`, `${I}blit(poseStack, ${g.x}, ${g.y}, 0.0F, 0.0F, ${g.w}, ${g.h}, ${g.w}, ${g.h});`);
    if (opacity < 1) out.push(`${I}RenderSystem.setShaderColor(1.0F, 1.0F, 1.0F, 1.0F);`);
    out.push(`${I}RenderSystem.disableBlend();`);
    return out;
  };

  // ---- Fields & init -------------------------------------------------------------
  const fields: string[] = [];
  const initLines: string[] = [];
  const overlayBlocks: string[] = []; // drawn after the widgets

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
        initLines.push(`${I}this.addRenderableWidget(${btn});`);
        // An image button: the vanilla button takes the clicks, its image is drawn over it
        if (el.variant === 'ICON') overlayBlocks.push([`${I}// ${v}: image over its button`, ...blit(textureConst(el), g, 1)].join('\n'));
        break;
      }
      case ElementType.TEXT_FIELD:
        need('net.minecraft.client.gui.components.EditBox');
        fields.push(`    private EditBox ${v};`);
        initLines.push(`${I}this.${v} = new EditBox(this.font, ${g.x}, ${g.y}, ${g.w}, ${g.h}, ${lit(jstr(el.label))});`);
        initLines.push(`${I}this.addRenderableWidget(this.${v});`);
        break;
      case ElementType.CHECKBOX:
        need('net.minecraft.client.gui.components.Checkbox');
        fields.push(`    private Checkbox ${v};`);
        initLines.push(f.checkboxBuilder
          ? `${I}this.${v} = Checkbox.builder(${lit(jstr(el.label))}, this.font).pos(${g.x}, ${g.y}).selected(${!!el.checked}).build();`
          : `${I}this.${v} = new Checkbox(${g.x}, ${g.y}, ${g.w}, ${g.h}, ${lit(jstr(el.label))}, ${!!el.checked});`);
        initLines.push(`${I}this.addRenderableWidget(this.${v});`);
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
        initLines.push(`${I}this.addRenderableWidget(this.${v});`);
        break;
      }
      case ElementType.DROPDOWN: {
        // A vanilla CycleButton: shows "Label: option" and steps to the next option on each click
        need('net.minecraft.client.gui.components.CycleButton');
        const options = (el.options ?? []).map(o => o.trim()).filter(Boolean);
        const values = (options.length ? options : [el.label ?? '']).map(jstr).join(', ');
        fields.push(`    private CycleButton<String> ${v};`);
        initLines.push(`${I}this.${v} = CycleButton.<String>builder(value -> ${lit('value')}).withValues(${values}).create(${g.x}, ${g.y}, ${g.w}, ${g.h}, ${lit(jstr(el.label))});`);
        initLines.push(`${I}this.addRenderableWidget(this.${v});`);
        break;
      }
      case ElementType.ENTITY: {
        need('net.minecraft.world.entity.LivingEntity');
        fields.push(`    private LivingEntity ${v};`);
        const id = (el.entityType || 'zombie').trim().toLowerCase();
        const full = id.includes(':') ? id : `minecraft:${id}`;
        initLines.push(`${I}// null outside a world (on the title screen, for example); nothing is drawn then`);
        if (full === 'minecraft:player') {
          initLines.push(`${I}this.${v} = this.minecraft.player;`);
        } else {
          need('net.minecraft.world.entity.EntityType');
          initLines.push(`${I}this.${v} = this.minecraft.level == null ? null : EntityType.byString(${jstr(full)})
${I}        .map(type -> type.create(this.minecraft.level))
${I}        .filter(e -> e instanceof LivingEntity).map(e -> (LivingEntity) e).orElse(null);`);
        }
        break;
      }
    }
  }

  // ---- Per-element drawing: what services/appearance.ts resolves --------------------
  const bodyBlocks: string[] = [];
  const tooltipBlocks: string[] = [];

  for (const el of elements) {
    const g = geom(el);
    const v = el.variableName;
    const a = resolveAppearance(el);
    const out: string[] = [`${I}// ${el.type}: ${v}`];
    const pushes: string[] = [];
    const hovered = `${v}Hovered`;
    const pulse = a.border !== null && a.border.hoverColor !== a.border.color;

    for (const effect of a.unexportable) out.push(`${I}// Not drawn: ${UNEXPORTABLE_LABEL[effect]}`);

    if (a.hover || pulse) out.push(`${I}boolean ${hovered} = mouseX >= ${g.x} && mouseX < ${g.x2} && mouseY >= ${g.y} && mouseY < ${g.y2};`);
    if (a.hover) {
      out.push(`${I}${pose}.pushPose();`);
      pushes.push(`${I}${pose}.popPose();`);
      if (a.hover.scale !== 1) {
        const s = a.hover.scale;
        out.push(`${I}if (${hovered}) {`, `${I}    ${pose}.translate(${g.cx}, ${g.cy}, 0);`, `${I}    ${pose}.scale(${s}F, ${s}F, 1.0F);`,
          `${I}    ${pose}.translate(-${g.cx}, -${g.cy}, 0);`, `${I}}`);
      } else {
        out.push(`${I}if (${hovered}) ${pose}.translate(${a.hover.dx}, ${a.hover.dy}, 0);`);
      }
    }

    // Rotation (around element centre)
    if (a.rotation !== 0) {
      out.push(`${I}${pose}.pushPose();`, `${I}${pose}.translate(${g.cx}, ${g.cy}, 0);`, `${I}${rotate(a.rotation)}`, `${I}${pose}.translate(-${g.cx}, -${g.cy}, 0);`);
      pushes.push(`${I}${pose}.popPose();`);
    }

    if (a.shadow) {
      const [ax, ay] = g.at(a.shadow.dx, a.shadow.dy);
      const [bx, by] = g.at(g.w + a.shadow.dx, g.h + a.shadow.dy);
      out.push(`${I}${fill(ax, ay, bx, by, hex(a.shadow.color))} // shadow`);
    }

    const { top, bottom } = a.fill;
    const box = top === bottom ? fill(g.x, g.y, g.x2, g.y2, hex(top)) : gradient(g.x, g.y, g.x2, g.y2, hex(top), hex(bottom));
    switch (el.type) {
      case ElementType.PANEL:
        out.push(`${I}${box}`);
        break;

      case ElementType.SLOT: {
        // The vanilla slot edge: dark top and left, white bottom and right
        const [x1] = g.at(1, 0), [, y1] = g.at(0, 1), [xr] = g.at(g.w - 1, 0), [, yb] = g.at(0, g.h - 1);
        out.push(`${I}${box}`, `${I}${fill(g.x, g.y, g.x2, y1, '0xFF373737')}`, `${I}${fill(g.x, g.y, x1, g.y2, '0xFF373737')}`,
          `${I}${fill(g.x, yb, g.x2, g.y2, '0xFFFFFFFF')}`, `${I}${fill(xr, g.y, g.x2, g.y2, '0xFFFFFFFF')}`);
        break;
      }

      case ElementType.LABEL: {
        const s = jstr(el.label);
        let tx = g.x;
        if (a.text.align === 'center') tx = `${g.x} + (${g.w} - this.font.width(${s})) / 2`;
        else if (a.text.align === 'right') tx = `${g.x2} - this.font.width(${s})`;
        out.push(`${I}${text(s, tx, g.y, hex(a.text.color), a.text.shadow)}`);
        break;
      }

      case ElementType.IMAGE:
        out.push(...blit(textureConst(el), g, a.opacity));
        break;

      case ElementType.ITEM: {
        need('net.minecraft.world.item.ItemStack', 'net.minecraft.world.item.Items');
        const stack = `new ItemStack(Items.${itemField(el.itemId)})`;
        if (f.gfx) out.push(`${I}g.renderItem(${stack}, ${g.x}, ${g.y});`);
        else if (f.poseItemRender) out.push(`${I}this.itemRenderer.renderAndDecorateItem(poseStack, ${stack}, ${g.x}, ${g.y});`);
        else out.push(`${I}this.itemRenderer.renderAndDecorateItem(${stack}, ${g.x}, ${g.y});`);
        break;
      }

      case ElementType.ENTITY: {
        need('net.minecraft.client.gui.screens.inventory.InventoryScreen');
        const size = Math.round(Math.min(g.w, g.h) / 2);
        const [fx, fy] = g.at(Math.floor(g.w / 2), g.h - 5);
        const follow = `${size}, (float) (${fx} - mouseX), (float) (${fy} - 50 - mouseY), this.${v}`;
        const call = f.bgInSuper ? `InventoryScreen.renderEntityInInventoryFollowsMouse(g, ${g.x}, ${g.y}, ${g.x2}, ${g.y2}, ${size}, 0.0625F, mouseX, mouseY, this.${v})`
          : f.gfx ? `InventoryScreen.renderEntityInInventoryFollowsMouse(g, ${fx}, ${fy}, ${follow})`
          : f.poseEntityRender ? `InventoryScreen.renderEntityInInventoryFollowsMouse(poseStack, ${fx}, ${fy}, ${follow})`
          : `InventoryScreen.renderEntityInInventory(${fx}, ${fy}, ${follow})`;
        out.push(`${I}if (this.${v} != null) ${call};`);
        break;
      }

      case ElementType.PROGRESS_BAR: {
        const p = Math.min(100, Math.max(0, el.progress ?? 0));
        const [bx2] = g.at(Math.round(g.w * p / 100), 0);
        out.push(`${I}${fill(g.x, g.y, g.x2, g.y2, '0xFF555555')}`, `${I}${fill(g.x, g.y, bx2, g.y2, hex(top))} // ${p}%`);
        break;
      }

      case ElementType.SCROLL_PANEL:
        out.push(`${I}${box}`);
        if (f.gfx) {
          out.push(`${I}g.enableScissor(${g.x}, ${g.y}, ${g.x2}, ${g.y2});`, `${I}// draw scrollable content here`, `${I}g.disableScissor();`);
        } else if (f.staticScissor) {
          out.push(`${I}enableScissor(${g.x}, ${g.y}, ${g.x2}, ${g.y2});`, `${I}// draw scrollable content here`, `${I}disableScissor();`);
        } else {
          out.push(`${I}// Scissor: RenderSystem.enableScissor(...) takes window pixels on this version; scale by getGuiScale().`);
        }
        break;
    }

    if (a.border) {
      const t = a.border.width;
      let bc = hex(a.border.color);
      if (pulse) {
        out.push(`${I}int ${v}Border = ${hovered} ? ${hex(a.border.hoverColor)} : ${bc};`);
        bc = `${v}Border`;
      }
      const [, yb] = g.at(0, g.h - t), [xr] = g.at(g.w - t, 0), [xt] = g.at(t, 0), [, yt] = g.at(0, t);
      out.push(`${I}${fill(g.x, g.y, g.x2, yt, bc)} // border`, `${I}${fill(g.x, yb, g.x2, g.y2, bc)}`,
        `${I}${fill(g.x, g.y, xt, g.y2, bc)}`, `${I}${fill(xr, g.y, g.x2, g.y2, bc)}`);
    }

    out.push(...pushes.reverse());

    // Widgets draw themselves; a block is kept only when there is something to draw
    if (out.length > 1) bodyBlocks.push(out.join('\n'));

    if (el.tooltip) {
      tooltipBlocks.push(`${I}if (mouseX >= ${g.x} && mouseX < ${g.x2} && mouseY >= ${g.y} && mouseY < ${g.y2}) {
${I}    ${tooltip(jstr(el.tooltip))}
${I}}`);
    }
  }

  // ---- Assemble ------------------------------------------------------------------
  const body = bodyBlocks.join('\n\n');
  const afterWidgets = [...overlayBlocks, ...tooltipBlocks].join('\n');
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
${afterWidgets}
    }`;
  } else {
    const ctx = f.gfx ? 'g' : 'poseStack';
    const sig = f.gfx ? 'GuiGraphics g' : 'PoseStack poseStack';
    renderMethods = `    @Override
    public void render(${sig}, int mouseX, int mouseY, float partialTick) {
        this.renderBackground(${ctx});
${body}
        super.render(${ctx}, mouseX, mouseY, partialTick); // widgets
${afterWidgets}
    }`;
  }

  const header: string[] = [];
  if (settings.packageName) header.push(`package ${settings.packageName};`, '');
  header.push(`// Generated by FlowGUI for ${settings.loader} ${settings.version} (Mojang names)`);
  if (f.fabric) header.push('// Needs Mojang mappings in build.gradle: mappings loom.officialMojangMappings()');
  if (settings.loader === ModLoader.NEOFORGE && !f.neoPackages) header.push('// NeoForge 1.20.1 still uses net.minecraftforge.* packages.');

  const constants: string[] = [];
  if (usesModId) constants.push(`    private static final String MOD_ID = ${jstr(settings.modId)};`);
  constants.push(...textureConsts);

  return [
    header.join('\n'),
    [...imports].sort().map(i => `import ${i};`).join('\n'),
    '',
    `${f.fabric ? '@Environment(EnvType.CLIENT)' : '@OnlyIn(Dist.CLIENT)'}\npublic class ${settings.className} extends Screen {`,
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
