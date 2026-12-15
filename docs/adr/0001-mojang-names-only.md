# Generated code uses Mojang names for every loader

FlowGUI had two Java generators: one in Mojang names for Forge and NeoForge, and one in Yarn names for Fabric, Quilt and the legacy targets (1.8.9, 1.12.2, LWJGL 2). Every element and every version gate had to be written twice, and the two drifted apart: fixes landed in one generator and not the other. We kept one generator, written in Mojang names, and removed the Yarn path and the legacy targets. 1.16.5 went with them, because it was never compiled and needs JDK 8. Fabric and Quilt projects get the same code as Forge, with `@Environment(EnvType.CLIENT)` in place of `@OnlyIn(Dist.CLIENT)`.

## Consequences

- A Fabric or Quilt project must build with Mojang mappings (`mappings loom.officialMojangMappings()` in `build.gradle`). A project on Yarn mappings cannot use the generated class as is. The generated header says so.
- Supported versions are 1.18.2, 1.19.4, 1.20.1, 1.20.4 and 1.21. NeoForge starts at 1.20.1. Saved screens set to a removed target open as Forge 1.20.1.
- Bringing Yarn back would mean a second name table for every class and method the generator emits, kept in step with the first. Don't add it without a user who needs it.
