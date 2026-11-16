# Dungeon Prompts: Corridor, Doors, Room Marks, Chest

## Where this is used

The dungeon view shows the party walking right along a stone corridor, from door to door (Darkest Dungeon style). It is on the party screen while the party is inside a dungeon, and in "While you were away" between the fights of a dungeon run.

**Today everything in it is drawn in code** (`apps/web/src/viewer/crawlScene.ts`): brick wall, floor, arched doorways, torches, a round mark over each door, and a small chest. The heroes are their normal sprites. Once these pictures exist, the scene can load them instead (that loading is not built yet). The plan is to have the scene look in `apps/web/public/sprites/dungeon/`, try `<theme>_<name>.png` and then `<name>.png`, and keep the drawn version for anything missing.

## Generator settings
- Side view, flat (no perspective), lit from the torches. The same pixel style as the characters (outline, 2-3 tone shading, no anti-aliasing).
- The scene is 180 units high, and the floor line is at 142. Draw at 1:1 and the game scales it with sharp pixels.
- Themes: `crypt` (grey stone and bones), `cave` (rough rock and roots), `fen` (wet green stone and moss), `ice`, `dunes` (sandstone), `keep` (dressed stone and banners), `spire` (dark violet stone). A dungeon uses its arena's theme.

## Pieces

| File | What | Size | Prompt | Palette |
|---|---|---|---|---|
| `wall.png` | Wall tile, repeats sideways | 128x142 | dark dungeon wall of stone bricks, a few cracks, faint moss at the bottom | #1a1620 #2a2432 #3d3346 #4a3e52 |
| `floor.png` | Floor strip, repeats sideways | 128x38 | worn flagstones seen from the side, dark joints | #2a2230 #352c3e #3d3346 |
| `door.png` | A doorway: stone arch, dark opening | 84x96 | heavy stone arch with keystone, black opening, iron hinges | #5a4a3a #3a2e24 #0b090e #8a7a6a |
| `door_open.png` | The same arch after the party has been through | 84x96 | the arch with dim torchlight inside | #5a4a3a #241d2a #7a5a3a |
| `torch.png` | Wall torch (the flame flickers in code) | 12x28 | iron wall sconce with a wooden torch, no flame | #5a3a20 #3a2a1a #8a8a8a |
| `chest.png` | The chest at the end, closed | 40x28 | iron-bound wooden treasure chest, gold lock | #7a4a20 #2a1a0a #c9a24a #f2d04a |
| `chest_open.png` | The chest, open | 40x34 | the same chest open, gold glow from inside | #7a4a20 #c9a24a #f2d04a #fff0a0 |

## Room marks (over each door, 24x24)

| File | Room | Prompt | Palette |
|---|---|---|---|
| `mark_fight.png` | Fight | two crossed swords | #d0c0a0 #8a7a6a |
| `mark_boss.png` | Boss | horned skull | #ff6a5a #8a2a2a #e8e0d0 |
| `mark_treasure.png` | Treasure | small pile of gold coins | #f2d04a #c9a24a |
| `mark_trap.png` | Trap | spikes coming out of the floor | #ff9a4a #8a8a8a |
| `mark_shrine.png` | Shrine | glowing chalice | #8ad0ff #e8e0d0 |
| `mark_curio.png` | Curio | strange idol with a question glow | #c08aff #5a4a6a |
