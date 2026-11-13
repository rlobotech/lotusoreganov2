<script lang="ts">
  import { WAIT_ID, WEAPON_ATTACK_ID, type MemberInfo, type SkillInfo } from '@game/shared';
  import { DAMAGE_COLORS } from '../inventory/itemUi.ts';
  import { actionName, specialTip } from './aiView.ts';
  import { cardAttr, weaponAttackCard } from './skillTips.ts';
  import { initials } from './skillTree.ts';

  /** The round icon of a row's action: a skill (hover: its Spellbook card), the weapon attack or wait. */
  let {
    id,
    member,
    catalog,
    size = 32,
  }: { id: string; member: MemberInfo; catalog: SkillInfo[]; size?: number } = $props();

  const s = $derived(catalog.find((k) => k.id === id));
  const color = $derived(
    s?.damageType ? (DAMAGE_COLORS[s.damageType as keyof typeof DAMAGE_COLORS] ?? '') : '',
  );
  const glyph = $derived(
    id === WEAPON_ATTACK_ID ? '⚔' : id === WAIT_ID ? 'W' : initials(actionName(id, catalog)),
  );
</script>

<span
  class="icon"
  class:special={!s}
  style:--c={color || 'var(--gold)'}
  style:--size="{size}px"
  data-tip={s || id === WEAPON_ATTACK_ID
    ? undefined
    : specialTip(id, member) || actionName(id, catalog)}
  data-card={s
    ? cardAttr(s, member)
    : id === WEAPON_ATTACK_ID
      ? JSON.stringify(weaponAttackCard(member))
      : undefined}
>
  {glyph}
</span>

<style>
  .icon {
    width: var(--size);
    height: var(--size);
    box-sizing: border-box;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    color: #fff;
    border: 2px solid var(--c);
    border-radius: 50%;
    background: color-mix(in srgb, var(--c) 28%, #14111a);
    cursor: help;
    user-select: none;
  }
  /* Weapon attack and wait: round like a skill, in gold. */
  .icon.special {
    font-size: calc(var(--size) * 0.5);
    border-width: 2px;
    background: radial-gradient(circle at 35% 30%, #5a4a22, #1c1710 80%);
    box-shadow: inset 0 0 0 1px #00000066;
  }
</style>
