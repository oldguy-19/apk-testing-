// ─── Emoji Data ───────────────────────────────────────────────────────────────
const EMOJIS = [
  // Smileys
  '😀','😃','😄','😁','😆','😅','🤣','😂','🙂','🙃','😉','😊','😇',
  '🥰','😍','🤩','😘','😗','😚','😙','🥲','😋','😛','😜','🤪','😝',
  '🤑','🤗','🤭','🤫','🤔','🤐','🤨','😐','😑','😶','😏','😒','🙄',
  '😬','🤥','😔','😪','🤤','😴','😷','🤒','🤕','🤢','🤮','🤧','🥵',
  '🥶','🥴','😵','🤯','🤠','🥳','🥸','😎','🤓','🧐','😕','😟','🙁',
  '☹️','😮','😯','😲','😳','🥺','😦','😧','😨','😰','😥','😢','😭',
  '😱','😖','😣','😞','😓','😩','😫','🥱','😤','😡','😠','🤬','😈',
  '👿','💀','☠️','💩','🤡','👹','👺','👻','👽','👾','🤖',
  // Gestures
  '👋','🤚','🖐','✋','🖖','👌','🤌','🤏','✌️','🤞','🤟','🤘','🤙',
  '👈','👉','👆','🖕','👇','☝️','👍','👎','✊','👊','🤛','🤜','👏',
  '🙌','🤲','🤝','🙏','✍️','💅','🤳','💪','🦾','🦵','🦶','👂','🦻',
  // Hearts & Symbols
  '❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞',
  '💓','💗','💖','💘','💝','💟','☮️','✝️','☯️','🕊️','🌈','⭐','🌟',
  '💫','✨','⚡','🔥','💥','❄️','🌊','🌀','🌸','🌺','🌻','🌹','🍀',
  // Objects
  '🎉','🎊','🎈','🎁','🎂','🎮','🎯','🎸','🎵','🎶','🎤','🎧','📱',
  '💻','🖥','⌨️','🖱','📷','📸','📹','🎥','📞','📟','📠','📺','📻',
  '🔑','🔒','🔓','🔨','⚙️','🔧','💡','🔦','💰','💳','🛒','🎒','🧳',
  // Animals
  '🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷',
  '🐸','🐵','🙈','🙉','🙊','🦆','🦅','🦉','🦇','🐺','🐗','🦄','🦋',
  // Food
  '🍕','🍔','🌮','🌯','🥗','🍜','🍣','🍱','🍩','🎂','🍰','🧁','🍦',
  '🍺','🥂','☕','🧋','🥤','🍹','🧃',
  // Travel
  '✈️','🚀','🛸','🚗','🚌','🚂','⛵','🏠','🏙','🌍','🗺','🏖','🏔',
  // Sports
  '⚽','🏀','🏈','⚾','🎾','🏐','🎱','🏓','🏸','🥊','🏆','🥇','🥈','🥉',
];

// ─── Emoji Picker Component ───────────────────────────────────────────────────
window.EmojiPicker = {
  rendered: false,

  render(containerId, onSelect) {
    const container = document.getElementById(containerId);
    if (!container) return;

    // Search input
    const search = document.createElement('input');
    search.type = 'text';
    search.placeholder = '🔍 Search emoji…';
    search.className = 'emoji-search';
    search.id = 'emoji-search-input';

    // Grid
    const grid = document.createElement('div');
    grid.className = 'emoji-grid';
    grid.id = 'emoji-grid';

    const render = (list) => {
      grid.innerHTML = '';
      list.forEach(em => {
        const btn = document.createElement('button');
        btn.className = 'emoji-btn-item';
        btn.textContent = em;
        btn.setAttribute('aria-label', em);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelect(em);
        });
        grid.appendChild(btn);
      });
    };

    render(EMOJIS);

    search.addEventListener('input', () => {
      const q = search.value.toLowerCase();
      if (!q) { render(EMOJIS); return; }
      // Simple filter: no metadata, just match visible character
      render(EMOJIS.filter(e => e.includes(q)));
    });

    container.appendChild(search);
    container.appendChild(grid);
    this.rendered = true;
  }
};
