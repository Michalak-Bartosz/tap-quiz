Team mode: one tile per team on the Host, and the team picker.

A Player named during a question carries `.team-mark`: the team's colour dot and name (`TeamMark.tsx`). Team colour is an accent only (top border, swatch, tint), never text. An empty team keeps its tile. The team picker is the shared Select with a colour swatch, on join, in the Player lobby and on the Host; its menu is portalled and shown in place here. Source: `src/components/TeamLobby.tsx`, `TeamSelector.tsx`.
