import { GuiElement, ElementType, ProjectSettings, McVersion, ModLoader, EventType, ActionType, EventAction } from '../types';

const getImports = (settings: ProjectSettings): string[] => {
  const common = [
    'net.minecraft.client.gui.screen.Screen',
  ];

  const isFabric = settings.loader === ModLoader.FABRIC || settings.loader === ModLoader.QUILT;
  const isLwjgl2 = settings.loader === ModLoader.LWJGL2;
  const version = settings.version;

  // Version Groupings
  const is120Plus = [McVersion.V1_20_1, McVersion.V1_20_4, McVersion.V1_21].includes(version);
  const isLegacy = [McVersion.V1_8_9, McVersion.V1_12_2].includes(version);

  if (isLwjgl2) {
    // Custom Client / LWJGL 2 imports
    const imports = [
      'net.minecraft.client.gui.GuiScreen',
      'net.minecraft.client.gui.GuiButton',
      'net.minecraft.client.gui.GuiTextField',
      'org.lwjgl.opengl.GL11',
      'java.awt.Color',
      'net.minecraft.util.ResourceLocation'
    ];
    if (version === McVersion.V1_12_2) {
      imports.push('net.minecraft.client.renderer.GlStateManager');
    }
    return imports;
  }

  // Standard Logic
  if (!isLegacy) {
    common.push('net.minecraft.text.Text'); // Text exists in modern
    common.push(
      'net.minecraft.client.gui.widget.ButtonWidget',
      'net.minecraft.client.gui.widget.TextFieldWidget',
      'net.minecraft.client.gui.widget.CheckboxWidget',
      'net.minecraft.client.gui.widget.SliderWidget',
      'net.minecraft.util.Identifier'
    );
    if (is120Plus) {
      common.push('net.minecraft.client.gui.DrawContext');
      common.push('net.minecraft.util.math.RotationAxis'); // For 1.20+ rotation
      common.push('net.minecraft.client.gui.screen.ingame.InventoryScreen');
      common.push('net.minecraft.item.Items');
      common.push('net.minecraft.item.ItemStack');
    } else {
      common.push(isFabric ? 'net.minecraft.client.util.math.MatrixStack' : 'com.mojang.blaze3d.vertex.PoseStack');
      common.push('com.mojang.blaze3d.systems.RenderSystem');
      // For 1.16-1.19 rotation often uses Vector3f or Quaternion
      common.push('net.minecraft.util.math.Vec3f');
    }
  } else {
    // Legacy
    common.push(
      'net.minecraft.client.gui.GuiScreen',
      'net.minecraft.client.gui.GuiButton',
      'net.minecraft.client.gui.GuiTextField',
      'net.minecraft.util.ResourceLocation'
    );
    if (version === McVersion.V1_8_9) {
      common.push('org.lwjgl.opengl.GL11');
    } else if (version === McVersion.V1_12_2) {
      common.push('net.minecraft.client.renderer.GlStateManager');
    }
  }

  if (isFabric) {
    common.push('net.fabricmc.api.EnvType', 'net.fabricmc.api.Environment');
  } else if (!isLwjgl2) {
    common.push('net.minecraftforge.api.distmarker.Dist', 'net.minecraftforge.api.distmarker.OnlyIn');
  }

  return common;
};

// Helper to calculate responsive position code
const getPosCode = (val: number, size: number, totalSize: number, isX: boolean, responsive: boolean): string => {
  if (!responsive) return `${Math.round(val)}`;
  const center = val + size / 2;
  const ratio = center / totalSize;
  if (ratio < 0.33) return `${Math.round(val)}`;
  else if (ratio > 0.66) {
    const offset = totalSize - val;
    return `this.${isX ? 'width' : 'height'} - ${Math.round(offset)}`;
  } else {
    const offset = val - (totalSize / 2);
    const sign = offset >= 0 ? '+' : '-';
    return `this.${isX ? 'width' : 'height'} / 2 ${sign} ${Math.abs(Math.round(offset))}`;
  }
};

const hexToInt = (colorStr?: string, opacity: number = 1) => {
  const hex = colorStr ? parseInt(colorStr.replace('#', ''), 16) : 0xFFFFFF;
  const alpha = Math.floor(opacity * 255);
  return (alpha << 24) | hex;
};

// --- Generator Functions for Advanced Effects ---

const generateGradientCode = (el: GuiElement, x: string, y: string, w: string, h: string, isLwjgl2: boolean, is120Plus: boolean) => {
  if (!el.gradient?.enabled) return '';

  const startColor = hexToInt(el.gradient.startColor, el.opacity);
  const endColor = hexToInt(el.gradient.endColor, el.opacity);

  // LWJGL 2 Gradient (Manual Quads)
  if (isLwjgl2) {
    // Assuming vertical gradient for simplicity in legacy
    return `        drawGradientRect(${x}, ${y}, ${w}, ${h}, ${startColor}, ${endColor});`;
  }

  // Modern Gradient
  if (is120Plus) {
    return `        context.fillGradient(${x}, ${y}, ${w}, ${h}, ${startColor}, ${endColor});`;
  } else {
    return `        fillGradient(matrices, ${x}, ${y}, ${w}, ${h}, ${startColor}, ${endColor});`;
  }
};

const generateShadowCode = (el: GuiElement, x: string, y: string, w: string, h: string, isLwjgl2: boolean, is120Plus: boolean) => {
  if (!el.shadow?.enabled) return '';

  const sColor = hexToInt(el.shadow.color, 0.5); // Simplified opacity
  const xOff = el.shadow.xOffset;
  const yOff = el.shadow.yOffset;

  // Shadow is just a rect behind
  if (isLwjgl2) {
    return `        drawRect(${x} + ${xOff}, ${y} + ${yOff}, ${w} + ${xOff}, ${h} + ${yOff}, ${sColor}); // Shadow`;
  }
  if (is120Plus) {
    return `        context.fill(${x} + ${xOff}, ${y} + ${yOff}, ${w} + ${xOff}, ${h} + ${yOff}, ${sColor});`;
  }
  return `        fill(matrices, ${x} + ${xOff}, ${y} + ${yOff}, ${w} + ${xOff}, ${h} + ${yOff}, ${sColor});`;
};

// ... Border code remains same ...
const generateBorderCode = (
  el: GuiElement, settings: ProjectSettings, ctxVar: string, isLegacy: boolean, isLwjgl2: boolean, is120Plus: boolean
) => {
  if (!el.borderWidth || el.borderWidth <= 0) return '';
  const bColor = hexToInt(el.borderColor, 1.0);
  const thick = el.borderWidth;

  const rects = [
    { x: el.x, y: el.y, w: el.width, h: thick },
    { x: el.x, y: el.y + el.height - thick, w: el.width, h: thick },
    { x: el.x, y: el.y, w: thick, h: el.height },
    { x: el.x + el.width - thick, y: el.y, w: thick, h: el.height },
  ];

  const lines = rects.map(r => {
    const x = getPosCode(r.x, r.w, settings.screenWidth, true, settings.responsive);
    const y = getPosCode(r.y, r.h, settings.screenHeight, false, settings.responsive);
    const x2 = settings.responsive ? `(${x} + ${r.w})` : `${r.x + r.w}`;
    const y2 = settings.responsive ? `(${y} + ${r.h})` : `${r.y + r.h}`;

    if (isLwjgl2) return `        drawRect(${x}, ${y}, ${x2}, ${y2}, ${bColor});`;
    if (isLegacy) return `        drawRect(${x}, ${y}, ${x2}, ${y2}, ${bColor});`;
    if (is120Plus) return `        context.fill(${x}, ${y}, ${x2}, ${y2}, ${bColor});`;
    return `        fill(matrices, ${x}, ${y}, ${x2}, ${y2}, ${bColor});`;
  });
  return `        // Border\n` + lines.join('\n') + '\n';
};

// Helper for Rotation
const generateRotationStart = (el: GuiElement, xCode: string, yCode: string, wCode: string, hCode: string, isLwjgl2: boolean, is120Plus: boolean) => {
  if (!el.rotation || el.rotation === 0) return '';

  // Calculate center
  const cx = `${xCode} + ${el.width}/2`;
  const cy = `${yCode} + ${el.height}/2`;

  if (isLwjgl2) {
    return `        GL11.glPushMatrix();
        GL11.glTranslatef(${cx}, ${cy}, 0);
        GL11.glRotatef(${el.rotation}f, 0, 0, 1);
        GL11.glTranslatef(-(${cx}), -(${cy}), 0);`;
  }

  if (is120Plus) {
    return `        context.getMatrices().push();
        context.getMatrices().translate(${cx}, ${cy}, 0);
        context.getMatrices().multiply(RotationAxis.POSITIVE_Z.rotationDegrees(${el.rotation}f));
        context.getMatrices().translate(-(${cx}), -(${cy}), 0);`;
  }

  // 1.16-1.19
  return `        matrices.push();
        matrices.translate(${cx}, ${cy}, 0);
        matrices.multiply(Vec3f.POSITIVE_Z.getDegreesQuaternion(${el.rotation}f));
        matrices.translate(-(${cx}), -(${cy}), 0);`;
};

const generateRotationEnd = (el: GuiElement, isLwjgl2: boolean, is120Plus: boolean) => {
  if (!el.rotation || el.rotation === 0) return '';
  if (isLwjgl2) return `        GL11.glPopMatrix();`;
  if (is120Plus) return `        context.getMatrices().pop();`;
  return `        matrices.pop();`;
};

const generateEventCode = (action: EventAction, isFabric: boolean, is120Plus: boolean, screens?: Array<{ id: string; settings: { className: string } }>): string => {
  if (!action || !action.type) return '';

  let code = '';
  switch (action.type) {
    case ActionType.OPEN_SCREEN:
      // Map screen ID to class name
      const targetScreen = screens?.find(s => s.id === action.value);
      const screenClassName = targetScreen?.settings.className || action.value;
      code = `MinecraftClient.getInstance().setScreen(new ${screenClassName}());`;
      break;
    case ActionType.EXECUTE_COMMAND:
      // Remove leading slash if present
      const cmd = action.value.startsWith('/') ? action.value.substring(1) : action.value;
      code = `MinecraftClient.getInstance().player.networkHandler.sendChatCommand("${cmd}");`;
      break;
    case ActionType.PLAY_SOUND:
      code = `MinecraftClient.getInstance().getSoundManager().play(PositionedSoundInstance.master(SoundEvents.${action.value.toUpperCase().replace(/\./g, '_')}, 1.0f));`;
      break;
    case ActionType.CUSTOM_CODE:
      code = action.value;
      break;
  }
  return code;
};

export const generateJavaCode = (elements: GuiElement[], settings: ProjectSettings, screens?: Array<{ id: string; settings: { className: string } }>): string => {
  const isFabric = settings.loader === ModLoader.FABRIC || settings.loader === ModLoader.QUILT;
  const isLwjgl2 = settings.loader === ModLoader.LWJGL2;
  const version = settings.version;
  const isLegacy = [McVersion.V1_8_9, McVersion.V1_12_2].includes(version);
  const is120Plus = [McVersion.V1_20_1, McVersion.V1_20_4, McVersion.V1_21].includes(version);

  // Forge / NeoForge on 1.16.5+ use official Mojang mappings (GuiGraphics, Component, EditBox...),
  // not Fabric's Yarn names (DrawContext, Text, TextFieldWidget...). They get their own generator.
  if (!isFabric && !isLwjgl2 && !isLegacy) {
    return generateMojangJavaCode(elements, settings, screens);
  }

  const imports = getImports(settings);

  let annotation = '';
  if (isFabric) annotation = '@Environment(EnvType.CLIENT)';
  else if (!isLwjgl2) annotation = '@OnlyIn(Dist.CLIENT)';

  const parentClass = (isLegacy || isLwjgl2) ? 'GuiScreen' : 'Screen';

  let constructor = '';
  if (isLegacy || isLwjgl2) {
    constructor = `    public ${settings.className}() { super(); }`;
  } else {
    constructor = `    public ${settings.className}() { super(Text.literal("Title")); }`;
  }

  const classDecl = `${annotation ? annotation + '\n' : ''}public class ${settings.className} extends ${parentClass} {`;

  // Fields ... (Same)
  const fields = elements.map(el => {
    if (isLegacy || isLwjgl2) {
      if (el.type === ElementType.TEXT_FIELD) return `    private GuiTextField ${el.variableName};`;
      if (el.type === ElementType.BUTTON) return `    private GuiButton ${el.variableName};`;
      return null;
    }
    switch (el.type) {
      case ElementType.TEXT_FIELD: return `    private TextFieldWidget ${el.variableName};`;
      case ElementType.CHECKBOX: return `    private CheckboxWidget ${el.variableName};`;
      case ElementType.SLIDER: return `    private SliderWidget ${el.variableName};`;
      default: return null;
    }
  }).filter(Boolean).join('\n');

  // Init ... (Same)
  const initSignature = (isLegacy || isLwjgl2) ? 'public void initGui()' : 'protected void init()';
  const superInit = (isLegacy || isLwjgl2) ? 'super.initGui();' : 'super.init();';

  const initBody = elements.map(el => {
    const xCode = getPosCode(el.x, el.width, settings.screenWidth, true, settings.responsive);
    const yCode = getPosCode(el.y, el.height, settings.screenHeight, false, settings.responsive);

    if (isLegacy || isLwjgl2) {
      if (el.type === ElementType.BUTTON) return `        this.buttonList.add(this.${el.variableName} = new GuiButton(0, ${xCode}, ${yCode}, ${el.width}, ${el.height}, "${el.label}"));`;
      if (el.type === ElementType.TEXT_FIELD) {
        const fontRenderer = version === McVersion.V1_12_2 ? 'this.fontRenderer' : 'this.fontRendererObj';
        return `        this.${el.variableName} = new GuiTextField(0, ${fontRenderer}, ${xCode}, ${yCode}, ${el.width}, ${el.height});
        this.${el.variableName}.setText("${el.label || ''}");`;
      }
      return '';
    }
    switch (el.type) {
      case ElementType.BUTTON:
        const onClickAction = el.events?.[EventType.ON_CLICK];
        const onClickCode = onClickAction ? generateEventCode(onClickAction, isFabric, is120Plus, screens) : '';
        return `        this.addDrawableChild(ButtonWidget.builder(Text.literal("${el.label}"), button -> {
            ${onClickCode}
        }).dimensions(${xCode}, ${yCode}, ${el.width}, ${el.height}).build());`;
      case ElementType.TEXT_FIELD:
        return `        this.${el.variableName} = new TextFieldWidget(this.textRenderer, ${xCode}, ${yCode}, ${el.width}, ${el.height}, Text.literal("${el.label || ''}"));
        this.addDrawableChild(this.${el.variableName});`;
      case ElementType.CHECKBOX:
        if (version !== McVersion.V1_20_4 && version !== McVersion.V1_21) {
          // CheckboxWidget.builder only exists from 1.20.3
          return `        this.${el.variableName} = new CheckboxWidget(${xCode}, ${yCode}, ${el.width}, ${el.height}, Text.literal("${el.label}"), ${!!el.checked});
        this.addDrawableChild(this.${el.variableName});`;
        }
        return `        this.${el.variableName} = CheckboxWidget.builder(Text.literal("${el.label}"), this.textRenderer).pos(${xCode}, ${yCode}).checked(${el.checked}).build();
        this.addDrawableChild(this.${el.variableName});`;
      case ElementType.SLIDER:
        return `        this.${el.variableName} = new SliderWidget(${xCode}, ${yCode}, ${el.width}, ${el.height}, Text.literal("${el.label}"), 0.5) {
            @Override protected void updateMessage() { this.setMessage(Text.literal("${el.label}: " + this.value)); }
            @Override protected void applyValue() {}
        };
        this.addDrawableChild(this.${el.variableName});`;
      default: return '';
    }
  }).filter(s => s).join('\n');

  const initMethod = `    @Override
    ${initSignature} {
        ${superInit}
${initBody}
    }`;

  // Render ...
  let renderSig = '';
  let ctxVar = 'matrices';
  if (is120Plus) { renderSig = 'public void render(DrawContext context, int mouseX, int mouseY, float delta)'; ctxVar = 'context'; }
  else if (isLegacy || isLwjgl2) { renderSig = 'public void drawScreen(int mouseX, int mouseY, float partialTicks)'; ctxVar = ''; }
  else { const stackType = isFabric ? 'MatrixStack' : 'PoseStack'; renderSig = `public void render(${stackType} matrices, int mouseX, int mouseY, float delta)`; }

  const superRender = (isLegacy || isLwjgl2) ? 'super.drawScreen(mouseX, mouseY, partialTicks);' : `super.render(${ctxVar}, mouseX, mouseY, delta);`;

  const renderBody = elements.map((el) => {
    const color = hexToInt(el.color, el.opacity);
    const hex = el.color ? parseInt(el.color.replace('#', ''), 16) : 0xFFFFFF;
    const xCode = getPosCode(el.x, el.width, settings.screenWidth, true, settings.responsive);
    const yCode = getPosCode(el.y, el.height, settings.screenHeight, false, settings.responsive);
    const wCode = settings.responsive ? `(${xCode} + ${el.width})` : `${el.x + el.width}`;
    const hCode = settings.responsive ? `(${yCode} + ${el.height})` : `${el.y + el.height}`;

    let codeBlock = '';

    // Wrap in rotation if needed
    codeBlock += generateRotationStart(el, xCode, yCode, wCode, hCode, isLwjgl2, is120Plus);

    // Advanced Effects Pre-render (Shadow)
    codeBlock += generateShadowCode(el, xCode, yCode, wCode, hCode, isLwjgl2, is120Plus);

    // Hover
    if (!isLegacy && !isLwjgl2 && el.hover?.enabled) {
      codeBlock += `        if (this.isMouseOver(mouseX, mouseY)) {\n`;
      codeBlock += `            // Hover Animation: ${el.hover.type} (Duration: ${el.hover.duration}s)\n`;

      switch (el.hover.type) {
        case 'SCALE':
          codeBlock += `            // Scale factor: ${el.hover.scale}\n`;
          codeBlock += `            // Logic: matrices.scale(${el.hover.scale}f, ${el.hover.scale}f, 1f);\n`;
          break;
        case 'LIFT':
          codeBlock += `            // Lift amount: -${el.hover.liftAmount}px\n`;
          codeBlock += `            matrices.translate(0, -${el.hover.liftAmount}, 0);\n`;
          break;
        case 'SLIDE_RIGHT':
          codeBlock += `            // Slide amount: +${el.hover.slideAmount}px\n`;
          codeBlock += `            matrices.translate(${el.hover.slideAmount}, 0, 0);\n`;
          break;
        case 'GLOW':
          codeBlock += `            // Glow: ${el.hover.glowColor} with blur ${el.hover.glowBlur}\n`;
          break;
        case 'BORDER_PULSE':
          codeBlock += `            // Pulse Border: ${el.hover.glowColor}\n`;
          break;
      }

      if (el.hover.brightness && el.hover.brightness !== 1) {
        codeBlock += `            // Brightness boost: ${el.hover.brightness}x\n`;
      }

      codeBlock += `        }\n`;
    }

    // Backdrop Blur Comment
    if (el.backdropBlur && el.backdropBlur > 0) {
      codeBlock += `        // Note: Backdrop blur (${el.backdropBlur}px) requires a custom shader or applying a blur shader to the background texture.\n`;
    }

    // Render Body
    const useLegacyRender = isLegacy || isLwjgl2;
    if (el.type === ElementType.PANEL || el.type === ElementType.SLOT || (el.type === ElementType.BUTTON && el.gradient?.enabled)) {
      // (Gradient logic reuse omitted, assuming simple fill for rotation update context)
      if (el.gradient?.enabled) {
        codeBlock += generateGradientCode(el, xCode, yCode, wCode, hCode, isLwjgl2, is120Plus);
      } else {
        if (useLegacyRender) {
          codeBlock += `        drawRect(${xCode}, ${yCode}, ${wCode}, ${hCode}, ${color});\n`;
        } else {
          if (is120Plus) codeBlock += `        context.fill(${xCode}, ${yCode}, ${wCode}, ${hCode}, ${color});\n`;
          else codeBlock += `        fill(matrices, ${xCode}, ${yCode}, ${wCode}, ${hCode}, ${color});\n`;
        }
      }
    } else if (el.type === ElementType.LABEL) {
      let xPos = xCode;
      if (el.textAlign === 'center') xPos = settings.responsive ? `(${xCode} + ${el.width} / 2) - ...` : `${el.x + el.width / 2} - ...`;
      if (useLegacyRender) {
        const fr = version === McVersion.V1_12_2 ? 'this.fontRenderer' : 'this.fontRendererObj';
        codeBlock += `        ${fr}.drawString("${el.label}", ${xPos}, ${yCode}, ${hex});\n`;
      } else {
        if (is120Plus) codeBlock += `        context.drawText(this.textRenderer, "${el.label}", ${xPos}, ${yCode}, ${hex}, ${el.textShadow !== false});\n`;
        else codeBlock += `        drawText(matrices, this.textRenderer, "${el.label}", ${xPos}, ${yCode}, ${hex});\n`;
      }
    } else if (el.type === ElementType.ENTITY) {
      codeBlock += `        // Entity: ${el.entityType}\n`;
      if (is120Plus) {
        codeBlock += `        InventoryScreen.drawEntity(context, ${xCode} + ${el.width}/2, ${yCode} + ${el.height} - 5, ${Math.min(el.width, el.height) / 2}, 0, 0, null); // Placeholder for entity instance\n`;
      } else {
        codeBlock += `        // InventoryScreen.drawEntity(${xCode} + ${el.width}/2, ${yCode} + ${el.height} - 5, ${Math.min(el.width, el.height) / 2}, 0, 0, null);\n`;
      }
    } else if (el.type === ElementType.ITEM) {
      codeBlock += `        // Item: ${el.itemId}\n`;
      if (is120Plus) {
        codeBlock += `        context.drawItem(new ItemStack(Items.${(el.itemId || 'stone').toUpperCase()}), ${xCode}, ${yCode});\n`;
      } else {
        codeBlock += `        this.itemRenderer.renderItemAndEffectIntoGUI(new ItemStack(Items.${(el.itemId || 'stone').toUpperCase()}), ${xCode}, ${yCode});\n`;
      }
    } else if (el.type === ElementType.PROGRESS_BAR) {
      const progress = Math.min(100, Math.max(0, el.progress || 0));
      const barWidth = settings.responsive ? `(int)((${wCode} - ${xCode}) * ${progress / 100.0})` : Math.round(el.width * (progress / 100.0));

      // Background
      if (is120Plus) codeBlock += `        context.fill(${xCode}, ${yCode}, ${wCode}, ${hCode}, 0xFF555555);\n`;
      else codeBlock += `        fill(matrices, ${xCode}, ${yCode}, ${wCode}, ${hCode}, 0xFF555555);\n`;

      // Foreground
      if (is120Plus) codeBlock += `        context.fill(${xCode}, ${yCode}, ${xCode} + ${barWidth}, ${hCode}, ${color});\n`;
      else codeBlock += `        fill(matrices, ${xCode}, ${yCode}, ${xCode} + ${barWidth}, ${hCode}, ${color});\n`;
    } else if (el.type === ElementType.SCROLL_PANEL) {
      codeBlock += `        // Scroll Panel (Scissor)\n`;
      if (is120Plus) {
        codeBlock += `        context.enableScissor(${xCode}, ${yCode}, ${xCode} + ${el.width}, ${yCode} + ${el.height});\n`;
        codeBlock += `        // Render content here...\n`;
        codeBlock += `        context.disableScissor();\n`;
      } else {
        codeBlock += `        // GL11.glEnable(GL11.GL_SCISSOR_TEST);\n`;
        codeBlock += `        // Render content here...\n`;
        codeBlock += `        // GL11.glDisable(GL11.GL_SCISSOR_TEST);\n`;
      }
    } else if (el.type === ElementType.DROPDOWN) {
      codeBlock += `        // Dropdown: ${el.label}\n`;
      // Render logic similar to button but with arrow
      if (is120Plus) {
        codeBlock += `        context.fill(${xCode}, ${yCode}, ${wCode}, ${hCode}, 0xFF000000);\n`;
        codeBlock += `        context.drawText(this.textRenderer, "${el.label}", ${xCode} + 4, ${yCode} + 6, 0xFFFFFF, false);\n`;
      } else {
        codeBlock += `        fill(matrices, ${xCode}, ${yCode}, ${wCode}, ${hCode}, 0xFF000000);\n`;
        codeBlock += `        drawString(matrices, this.textRenderer, "${el.label}", ${xCode} + 4, ${yCode} + 6, 0xFFFFFF);\n`;
      }
    }

    // Tooltip Logic
    if (el.tooltip) {
      codeBlock += `        if (mouseX >= ${xCode} && mouseX <= ${wCode} && mouseY >= ${yCode} && mouseY <= ${hCode}) {\n`;
      if (is120Plus) {
        codeBlock += `            context.drawTooltip(this.textRenderer, Text.literal("${el.tooltip}"), mouseX, mouseY);\n`;
      } else if (!isLegacy && !isLwjgl2) {
        codeBlock += `            this.renderTooltip(matrices, Text.literal("${el.tooltip}"), mouseX, mouseY);\n`;
      } else {
        codeBlock += `            this.drawHoveringText(java.util.Collections.singletonList("${el.tooltip}"), mouseX, mouseY);\n`;
      }
      codeBlock += `        }\n`;
    }

    codeBlock += generateBorderCode(el, settings, ctxVar, isLegacy, isLwjgl2, is120Plus);
    codeBlock += generateRotationEnd(el, isLwjgl2, is120Plus);

    return codeBlock;
  }).filter(s => s).join('\n');

  // 1.20.2+: Screen.render() draws the background itself (and 1.21 throws if the blur runs twice per frame).
  // Legacy GuiScreen uses drawDefaultBackground().
  let backgroundCall = `this.renderBackground(${ctxVar});`;
  if (isLegacy || isLwjgl2) backgroundCall = 'this.drawDefaultBackground();';
  else if (version === McVersion.V1_20_4 || version === McVersion.V1_21) backgroundCall = '// Background is drawn by super.render() on 1.20.2+';

  const renderMethod = `    @Override
    ${renderSig} {
        ${backgroundCall}
        ${superRender}
${renderBody}
    }`;

  return [
    imports.map(i => `import ${i};`).join('\n'),
    '',
    classDecl,
    fields ? '\n' + fields : '',
    '',
    constructor,
    '',
    initMethod,
    '',
    renderMethod,
    '}'
  ].join('\n');
};

// =====================================================================================
// Forge / NeoForge generator (official Mojang mappings), Minecraft 1.16.5 - 1.21.x
// =====================================================================================

interface MojangFlags {
  version: McVersion;
  neoPackages: boolean;       // net.neoforged.* (NeoForge 20.2+); 1.20.1 NeoForge still used net.minecraftforge.*
  gfx: boolean;               // GuiGraphics (1.20+), else PoseStack + GuiComponent statics
  bgInSuper: boolean;         // 1.20.2+: Screen.render() calls renderBackground() itself
  componentLiteral: boolean;  // Component.literal (1.19+), else new TextComponent
  buttonBuilder: boolean;     // Button.builder (1.19.3+)
  axis: boolean;              // com.mojang.math.Axis (1.19.3+), else com.mojang.math.Vector3f
  checkboxBuilder: boolean;   // Checkbox.builder (1.20.3+)
  rlFactory: boolean;         // ResourceLocation.fromNamespaceAndPath (1.21+), else constructor
  addRenderableWidget: boolean; // 1.17+, else addButton
  setShaderTexture: boolean;  // RenderSystem.setShaderTexture (1.17+), else TextureManager.bind
  poseItemRender: boolean;    // 1.19.4: renderAndDecorateItem(PoseStack, stack, x, y)
  staticScissor: boolean;     // 1.19.4: GuiComponent.enableScissor
  sendCommand: boolean;       // 1.19+: player.connection.sendCommand, else player.chat("/...")
}

const getMojangFlags = (s: ProjectSettings): MojangFlags => {
  const v = s.version;
  const is = (...vs: McVersion[]) => vs.includes(v);
  const v1194plus = is(McVersion.V1_19_4, McVersion.V1_20_1, McVersion.V1_20_4, McVersion.V1_21);
  const v120plus = is(McVersion.V1_20_1, McVersion.V1_20_4, McVersion.V1_21);
  const v1204plus = is(McVersion.V1_20_4, McVersion.V1_21);
  return {
    version: v,
    neoPackages: s.loader === ModLoader.NEOFORGE && v1204plus,
    gfx: v120plus,
    bgInSuper: v1204plus,
    componentLiteral: v1194plus,
    buttonBuilder: v1194plus,
    axis: v1194plus,
    checkboxBuilder: v1204plus,
    rlFactory: v === McVersion.V1_21,
    addRenderableWidget: v !== McVersion.V1_16_5,
    setShaderTexture: v !== McVersion.V1_16_5,
    poseItemRender: v === McVersion.V1_19_4,
    staticScissor: v === McVersion.V1_19_4,
    sendCommand: v1194plus,
  };
};

// Java string literal
const jstr = (s: string | undefined) =>
  `"${(s ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n')}"`;

// Accepts #rgb, #rrggbb, #rrggbbaa, rgb(), rgba(); returns a Java int literal 0xAARRGGBB
const argbLiteral = (color: string | undefined, opacity: number = 1, fallback: number = 0xFFFFFF): string => {
  let rgb = fallback;
  let a = 1;
  const c = (color ?? '').trim();
  const m = c.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
  if (m) {
    rgb = ((+m[1] & 255) << 16) | ((+m[2] & 255) << 8) | (+m[3] & 255);
    if (m[4] !== undefined) a = parseFloat(m[4]);
  } else if (c) {
    let h = c.replace('#', '');
    if (/^[0-9a-f]{3}$/i.test(h)) h = h.split('').map(ch => ch + ch).join('');
    if (/^[0-9a-f]{8}$/i.test(h)) { a = parseInt(h.slice(6), 16) / 255; h = h.slice(0, 6); }
    if (/^[0-9a-f]{6}$/i.test(h)) rgb = parseInt(h, 16);
  }
  const alpha = Math.round(Math.max(0, Math.min(1, a * (opacity ?? 1))) * 255);
  return '0x' + ((((alpha & 255) << 24) | rgb) >>> 0).toString(16).toUpperCase().padStart(8, '0');
};

const toConstName = (name: string) =>
  name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').toUpperCase();

const toSnake = (name: string) =>
  name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').toLowerCase();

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

function generateMojangJavaCode(
  elements: GuiElement[],
  settings: ProjectSettings,
  screens?: Array<{ id: string; settings: { className: string } }>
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
        need('net.minecraft.client.Minecraft', 'net.minecraft.client.resources.sounds.SimpleSoundInstance', 'net.minecraft.sounds.SoundEvents');
        const field = action.value.replace(/^minecraft:/, '').toUpperCase().replace(/[^A-Z0-9]/g, '_');
        return `Minecraft.getInstance().getSoundManager().play(SimpleSoundInstance.forUI(SoundEvents.${field}, 1.0F));`;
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
        const id = (el.itemId || 'stone').replace(/^minecraft:/, '').toUpperCase().replace(/[^A-Z0-9]/g, '_');
        const stack = `new ItemStack(Items.${id})`;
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
