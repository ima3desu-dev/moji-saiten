import { addProfile, getLastProfileId, listProfiles, removeProfile, renameProfile, setLastProfileId } from '../store/profiles';
import type { AppContext } from './app';
import { button, h } from './dom';

export function profileScreen(ctx: AppContext): HTMLElement {
  let editing = false;
  let pendingDelete: string | null = null;
  const root = h('main', { class: 'screen' });

  const render = () => {
    const profiles = listProfiles(ctx.kv);
    const last = getLastProfileId(ctx.kv);
    const list = h('div', { class: 'stack' });
    for (const p of profiles) {
      if (editing) {
        // 名前の変更と削除は、画面の中で行う(ブラウザのダイアログは使わない)
        const input = h('input', { id: `name-${p.id}`, value: p.name, maxlength: 12, autocomplete: 'off', 'aria-label': `${p.name} の なまえ` });
        const save = button('ほぞん', () => {
          if (!input.value.trim()) return;
          renameProfile(ctx.kv, p.id, input.value);
          render();
        }, 'secondary');
        save.setAttribute('aria-label', `${p.name} の なまえを ほぞん`);
        const del = button('けす', () => {
          pendingDelete = p.id;
          render();
        }, 'danger');
        del.setAttribute('aria-label', `${p.name} を けす`);
        list.append(h('div', { class: 'row edit-row' }, input, save, del));
        if (pendingDelete === p.id) {
          list.append(
            h(
              'div',
              { class: 'confirm', role: 'alert' },
              h('p', {}, `${p.name} と その きろくを けしますか?`),
              h(
                'div',
                { class: 'row' },
                button('けす', () => {
                  removeProfile(ctx.kv, p.id);
                  pendingDelete = null;
                  render();
                }, 'danger'),
                button('やめる', () => {
                  pendingDelete = null;
                  render();
                }, 'secondary'),
              ),
            ),
          );
        }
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
      profiles.length > 0 ? button(editing ? 'おわり' : 'へんしゅう', () => ((editing = !editing), (pendingDelete = null), render()), 'link') : null,
    ];
    root.replaceChildren(...parts.filter((p): p is Node => p != null));
  };
  render();
  return root;
}
