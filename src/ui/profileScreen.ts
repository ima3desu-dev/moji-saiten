import { addProfile, getLastProfileId, listProfiles, removeProfile, renameProfile, setLastProfileId } from '../store/profiles';
import type { AppContext } from './app';
import { button, h } from './dom';

export function profileScreen(ctx: AppContext): HTMLElement {
  let editing = false;
  const root = h('main', { class: 'screen' });

  const render = () => {
    const profiles = listProfiles(ctx.kv);
    const last = getLastProfileId(ctx.kv);
    const list = h('div', { class: 'stack' });
    for (const p of profiles) {
      if (editing) {
        list.append(
          h(
            'div',
            { class: 'row' },
            button(`${p.name} の なまえを かえる`, () => {
              const name = prompt('あたらしい なまえ', p.name);
              if (name && name.trim()) renameProfile(ctx.kv, p.id, name);
              render();
            }, 'secondary'),
            button('けす', () => {
              if (confirm(`${p.name} と その きろくを けしますか?`)) removeProfile(ctx.kv, p.id);
              render();
            }, 'danger'),
          ),
        );
      } else {
        list.append(
          button(p.name, () => {
            setLastProfileId(ctx.kv, p.id);
            ctx.profileId = p.id;
            ctx.go({ name: 'home' });
          }, p.id === last ? 'primary big' : 'big'),
        );
      }
    }
    const form = h('form', { class: 'add hidden' });
    const input = h('input', { id: 'new-name', maxlength: 12, autocomplete: 'off' });
    form.append(
      h('label', { for: 'new-name' }, 'なまえ'),
      input,
      h('button', { type: 'submit', class: 'btn primary' }, 'とうろく'),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!input.value.trim()) return;
      addProfile(ctx.kv, input.value);
      render();
    });
    const parts: (Node | null)[] = [
      h('h1', {}, 'だれが れんしゅうする?'),
      list,
      profiles.length === 0 ? h('p', { class: 'note' }, 'まず なまえを とうろくしてね') : null,
      button('+ ついか', () => {
        form.classList.remove('hidden');
        input.focus();
      }, 'secondary'),
      form,
      profiles.length > 0 ? button(editing ? 'おわり' : 'へんしゅう', () => ((editing = !editing), render()), 'link') : null,
    ];
    root.replaceChildren(...parts.filter((p): p is Node => p != null));
  };
  render();
  return root;
}
