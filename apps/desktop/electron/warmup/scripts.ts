/**
 * Helpers de DOM injetados nas páginas do Facebook.
 *
 * Estrutura real descoberta inspecionando o feed (não é a que a documentação
 * sugere):
 *
 * - Posts NÃO têm `role="article"` e o feed NÃO tem `div[role="feed"]`.
 * - O botão de reação tem rótulo acessível `"Reagir com Curtir ao post de X"`.
 * - O "post" é o ancestral que contém Reagir + Comentar + Compartilhar.
 * - O seletor de reações só abre com hover real do mouse (CDP Input), e
 *   aparece como `div[role="dialog"]` com rótulos Curtir/Amei/Força/Haha/Uau/
 *   Triste/Grr.
 *
 * Por isso a detecção parte dos botões de ação, e não de seletores frágeis
 * de layout.
 */

/**
 * Prelúdio com utilitários injetados em todo script.
 */
export const FB_HELPERS = String.raw`
const __fb = {
  norm(text) {
    return String(text || '').replace(/\\s+/g, ' ').trim();
  },
  label(el) {
    if (!el || !el.getAttribute) return '';
    return this.norm(el.getAttribute('aria-label') || el.getAttribute('title') || '');
  },
  lower(el) {
    return this.label(el).toLowerCase();
  },

  /**
   * Reconhece o controle de reação em qualquer idioma/estado.
   *
   * Rótulos reais observados no feed:
   * - não reagido: "Reagir com Curtir ao post de X" / "React to X"
   * - reagido:     "Remover Curtir do post de X" / "Alterar a reação Curtir no post de X"
   */
  isReactLabel(text) {
    const t = String(text || '').toLowerCase();
    if (!t) return false;
    // Contadores como "Curtir: 27 mil pessoas" não são botões.
    if (/^(curtir|like|amei|love|haha|uau|wow|triste|sad|grr)\s*:/.test(t)) return false;
    return /^reagir com /.test(t) ||
      /^reagir ao post/.test(t) ||
      /^react to /.test(t) ||
      /^remover /.test(t) ||
      /^alterar a rea/.test(t) ||
      /^remove /.test(t) ||
      /^change /.test(t) ||
      /^descurtir$/.test(t) ||
      /^desfazer$/.test(t) ||
      /^curtir$/.test(t) ||
      /^like$/.test(t) ||
      /^unlike$/.test(t);
  },

  /**
   * Já reagiu? Os rótulos reais de reação aplicada são "Remover X do post" e
   * "Alterar a reação X no post", onde X é a reação (Curtir, Amei, Uau...).
   */
  isLikedLabel(text) {
    const t = String(text || '').toLowerCase();
    if (!t) return false;
    if (/^(curtir|like|amei|love|haha|uau|wow|triste|sad|grr)\s*:/.test(t)) return false;
    return /^remover /.test(t) ||
      /^alterar a rea/.test(t) ||
      /^remove /.test(t) ||
      /^change /.test(t) ||
      /^descurtir/.test(t) ||
      /^desfazer/.test(t) ||
      /^unlike/.test(t);
  },

  /** Todos os botões com rótulo acessível. */
  labeled() {
    return Array.from(document.querySelectorAll('[aria-label]')).filter(
      (el) => el.getAttribute('aria-label') && el.getBoundingClientRect().width > 0,
    );
  },

  /**
   * Posts da página. Cada post é o ancestral do botão de reação que também
   * contém Comentar e Compartilhar.
   */
  posts() {
    const result = [];
    const seen = new Set();
    for (const el of this.labeled()) {
      if (!this.isReactLabel(this.label(el))) continue;
      let cur = el;
      let depth = 0;
      while (cur && depth < 16) {
        const labels = Array.from(cur.querySelectorAll('[aria-label]')).map((n) =>
          (n.getAttribute('aria-label') || '').toLowerCase(),
        );
        const hasComment = labels.some((l) => /^comentar|^comment/.test(l));
        const hasShare = labels.some((l) => /^compartilhar|^share/.test(l));
        if (hasComment && hasShare) break;
        cur = cur.parentElement;
        depth += 1;
      }
      if (!cur || seen.has(cur)) continue;
      seen.add(cur);
      result.push(cur);
    }
    return result;
  },

  /** Botão de reagir de um post. */
  reactButton(post) {
    return this.labeled().find((el) => {
      if (!post.contains(el)) return false;
      return this.isReactLabel(this.label(el));
    }) || null;
  },

  /** Botão de comentar de um post. */
  commentButton(post) {
    return this.labeled().find((el) => {
      if (!post.contains(el)) return false;
      return /^comentar|^comment/.test(this.lower(el));
    }) || null;
  },

  /** Botão de compartilhar de um post. */
  shareButton(post) {
    return this.labeled().find((el) => {
      if (!post.contains(el)) return false;
      return /^compartilhar|^share/.test(this.lower(el));
    }) || null;
  },

  /** Post já recebeu reação? */
  isReacted(post) {
    const btn = this.reactButton(post);
    if (!btn) return false;
    return this.isLikedLabel(this.label(btn));
  },

  /**
   * Dispara o hover de verdade no elemento.
   *
   * O seletor de reações do Facebook responde a eventos de ponteiro reais,
   * então dispara a sequência completa de eventos.
   */
  hover(el) {
    const fire = (name, Ctor) => {
      try {
        el.dispatchEvent(new Ctor(name, { bubbles: true, cancelable: true, view: window }));
      } catch (err) {
        /* ignora */
      }
    };
    fire('pointerover', PointerEvent);
    fire('pointerenter', PointerEvent);
    fire('mouseover', MouseEvent);
    fire('mouseenter', MouseEvent);
    fire('mousemove', MouseEvent);
  },

  /** Opções do seletor de reações, se estiver aberto. */
  reactionOptions() {
    const wanted = /^(curtir|like|amei|love|força|forca|care|haha|uau|wow|triste|sad|grr|raiva|angry)$/i;

    // O seletor aparece como um diálogo identificado por "Fechar reações".
    const dialogs = Array.from(document.querySelectorAll('div[role="dialog"]'));
    const reactionDialog = dialogs.find((d) => {
      const text = (d.getAttribute('aria-label') || '') + ' ' + (d.innerText || '');
      return /fechar rea|close reac/i.test(text);
    });

    const scope = reactionDialog || document;
    return Array.from(scope.querySelectorAll('[aria-label]')).filter(
      (el) => wanted.test(this.norm(el.getAttribute('aria-label'))) &&
        el.getBoundingClientRect().width > 0,
    );
  },

  /** Clica no centro do elemento. */
  tap(el) {
    if (!el) return false;
    try {
      el.scrollIntoView({ block: 'center' });
    } catch (err) {
      /* ignora */
    }
    try {
      el.click();
      return true;
    } catch (err) {
      return false;
    }
  },

  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  },

  /**
   * A página atual é uma página indisponível do Facebook?
   *
   * Mensagens reais observadas:
   *  - "Este conteúdo não está disponível no momento"
   *  - "Esta página não está disponível"
   *  - "O link pode estar quebrado ou a página pode ter sido removida"
   */
  isBrokenPage() {
    const text = String(document.body ? document.body.innerText : '')
      .replace(/\s+/g, ' ')
      .toLowerCase();
    if (!text) return false;
    // A home e páginas normais têm muito conteúdo; página de erro é curta.
    if (text.length > 3000) return false;
    return /conteúdo não está disponível|conteudo nao esta disponivel|página não está disponível|pagina nao esta disponivel|page isn't available|content isn't available|link pode estar quebrado|página pode ter sido removida|this content isn't available|this page isn't available/.test(
      text,
    );
  },

  /** Clica em "Ir para o Feed", quando a página de erro oferece o botão. */
  goToFeedButton() {
    const el = Array.from(document.querySelectorAll('[role="button"], a, span')).find((e) =>
      /^(ir para o feed|go to feed)$/i.test(this.norm(e.textContent)),
    );
    if (!el) return false;
    return this.tap(el);
  },

  /** Clicou no ícone de início do header? Usado para recuperar de página quebrada. */
  goHome() {
    const home = this.labeled().find((el) =>
      /^(página inicial|pagina inicial|home|início|inicio)$/i.test(this.label(el)),
    );
    if (home && this.tap(home)) return true;
    return false;
  },

  /**
   * Botões "Seguir" visíveis.
   *
   * No feed o botão é uma div com role button, texto "Seguir" e sem
   * aria-label, por isso a busca precisa considerar o texto do elemento.
   *
   * Só devolve botões dentro da viewport: clicar em coordenada fora da tela
   * não tem efeito e fazia a ação reportar falha sem tentar de verdade.
   */
  followButtons() {
    const out = [];
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const candidates = Array.from(
      document.querySelectorAll('[role="button"], button, [aria-label]'),
    );
    for (const el of candidates) {
      const aria = this.label(el).toLowerCase();
      const text = this.norm(el.textContent).toLowerCase();
      const isFollow = /^(seguir|follow)$/.test(aria) || text === 'seguir' || text === 'follow';
      if (!isFollow) continue;
      if (/^seguindo|^following|deixar de seguir|unfollow/.test(aria)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      // Ignora botões fora da área visível.
      if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
      out.push({
        el,
        x: Math.round(r.x + r.width / 2),
        y: Math.round(r.y + r.height / 2),
        text: this.norm(el.textContent),
      });
    }
    return out;
  },

  /**
   * Rola até o primeiro botão "Seguir" e devolve a coordenada atualizada.
   *
   * Usado quando existe botão na página mas nenhum na área visível.
   */
  scrollToFollowButton() {
    const vh = window.innerHeight;
    const candidates = Array.from(
      document.querySelectorAll('[role="button"], button, [aria-label]'),
    );
    for (const el of candidates) {
      const aria = this.label(el).toLowerCase();
      const text = this.norm(el.textContent).toLowerCase();
      const isFollow = /^(seguir|follow)$/.test(aria) || text === 'seguir' || text === 'follow';
      if (!isFollow) continue;
      if (/^seguindo|^following|deixar de seguir|unfollow/.test(aria)) continue;
      const box = el.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) continue;
      try {
        el.scrollIntoView({ block: 'center' });
      } catch (err) {
        /* ignora */
      }
      const r = el.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= vh) continue;
      return {
        ok: true,
        x: Math.round(r.x + r.width / 2),
        y: Math.round(r.y + r.height / 2),
      };
    }
    return { ok: false };
  },

  /** Texto do botão (Seguir/Seguindo) para confirmar o resultado. */
  followState(el) {
    if (!el) return '';
    const aria = this.label(el).toLowerCase();
    const text = this.norm(el.textContent).toLowerCase();
    return aria || text;
  },

  /**
   * Links de perfis e páginas no feed.
   *
   * Os formatos reais são profile.php?id=..., /slug e
   * https://www.facebook.com/slug, sempre com parâmetros de rastreio.
   */
  profileLinks() {
    const blocked = [
      'friends', 'watch', 'marketplace', 'gaming', 'groups', 'events', 'reels', 'reel',
      'stories', 'messages', 'notifications', 'login', 'help', 'business', 'policies',
      'privacy', 'saved', 'onthisday', 'crisisresponse', 'ads', 'ad_campaign', 'photo',
      'share', 'sharer', 'l.php', 'hashtag', 'search', 'settings', 'bookmarks',
    ];
    const seen = new Set();
    const out = [];

    for (const a of Array.from(document.querySelectorAll('a[href]'))) {
      const raw = a.getAttribute('href') || '';
      if (!raw) continue;
      const href = raw.split('?')[0].replace(/#.*$/, '');
      if (!href) continue;

      let normalized = '';
      const absolute = raw.match(/^https:\/\/www\.facebook\.com\/(profile\.php\?id=\d+)/);
      if (absolute) {
        normalized = '/' + absolute[1];
      } else if (/^https:\/\/www\.facebook\.com\/[A-Za-z0-9._-]+\/?$/.test(href)) {
        normalized = href.replace('https://www.facebook.com', '');
      } else if (/^profile\.php\?id=\d+$/.test(raw.split('&')[0])) {
        normalized = '/' + raw.split('&')[0];
      } else if (/^\/[A-Za-z0-9._-]+\/?$/.test(href)) {
        normalized = href;
      }
      if (!normalized) continue;

      const slug = normalized.replace(/^\//, '').replace(/\/$/, '').toLowerCase();
      if (!slug || blocked.some((b) => slug === b || slug.startsWith(b + '/'))) continue;
      if (slug.length < 3) continue;
      if (seen.has(slug)) continue;
      seen.add(slug);

      const text = this.norm(a.textContent).slice(0, 40);
      out.push({ href: normalized, name: text });
      if (out.length >= 40) break;
    }
    return out;
  },
};
`

/** Monta um script completo já com os helpers injetados. */
export function withHelpers(body: string): string {
  return `(async () => {\n${FB_HELPERS}\n${body}\n})()`
}

/** Conta quantos posts reais existem na página. */
export const COUNT_POSTS_SCRIPT = withHelpers('return __fb.posts().length;')

/** Rola a página por um tempo, em passos com variação, simulando leitura. */
export function scrollFeedScript(durationSeconds: number): string {
  return withHelpers(String.raw`
    const deadline = Date.now() + ${Math.round(durationSeconds * 1000)};
    let steps = 0;
    while (Date.now() < deadline) {
      const step = 260 + Math.floor(Math.random() * 480);
      window.scrollBy({ top: step, behavior: 'smooth' });
      steps += 1;
      await __fb.sleep(700 + Math.floor(Math.random() * 1500));
      if (Math.random() < 0.06) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        await __fb.sleep(1200 + Math.floor(Math.random() * 1400));
      }
    }
    return steps;
  `)
}

/**
 * Curte posts do feed.
 *
 * Como o seletor de reações exige hover real, aqui usamos o clique direto no
 * botão de reagir, que aplica "Curtir". O resultado só conta quando o rótulo
 * do botão muda para Descurtir.
 */
export function likePostsScript(amount: number): string {
  return withHelpers(String.raw`
    const limit = ${Math.max(1, Math.round(amount))};
    let liked = 0;
    const notes = [];

    for (const post of __fb.posts()) {
      if (liked >= limit) break;
      const btn = __fb.reactButton(post);
      if (!btn) { notes.push('sem botão de reação'); continue; }
      if (__fb.isReacted(post)) { notes.push('já reagido'); continue; }

      __fb.tap(btn);
      await __fb.sleep(700 + Math.floor(Math.random() * 800));

      if (__fb.isReacted(post)) {
        liked += 1;
        notes.push('curtido');
      } else {
        notes.push('sem confirmação do clique');
      }
      await __fb.sleep(500 + Math.floor(Math.random() * 700));
    }

    return { liked, notes };
  `)
}

/**
 * Aplica uma reação específica em posts do feed.
 *
 * O Facebook só abre o seletor com hover real do mouse. Este script faz o
 * hover e procura as opções; quando o seletor não abre, devolve `needsHover`
 * para o motor usar o caminho nativo (CDP Input) e tentar de novo.
 */
export function reactPostsScript(amount: number, aliases: string[]): string {
  return withHelpers(String.raw`
    const limit = ${Math.max(1, Math.round(amount))};
    const aliases = ${JSON.stringify(aliases.map((a) => a.toLowerCase()))};
    let reacted = 0;
    const notes = [];
    let needsHover = false;

    for (const post of __fb.posts()) {
      if (reacted >= limit) break;
      const btn = __fb.reactButton(post);
      if (!btn) { notes.push('sem botão de reação'); continue; }
      if (__fb.isReacted(post)) { notes.push('já reagido'); continue; }

      __fb.hover(btn);
      await __fb.sleep(600 + Math.floor(Math.random() * 500));

      const options = __fb.reactionOptions();
      if (options.length === 0) {
        needsHover = true;
        notes.push('seletor não abriu');
        continue;
      }

      const option = options.find((el) => {
        const label = __fb.norm(el.getAttribute('aria-label')).toLowerCase();
        return aliases.some((a) => label === a);
      });

      if (!option) {
        notes.push('reação não encontrada no seletor');
        continue;
      }

      __fb.tap(option);
      await __fb.sleep(700 + Math.floor(Math.random() * 700));

      if (__fb.isReacted(post)) {
        reacted += 1;
        notes.push('reagido');
      } else {
        notes.push('sem confirmação');
      }
      await __fb.sleep(500 + Math.floor(Math.random() * 700));
    }

    return { reacted, notes, needsHover };
  `)
}

/**
 * Prepara uma reação via hover nativo.
 *
 * Devolve as coordenadas do botão de reação do próximo post ainda sem
 * reação, para o motor mover o mouse de verdade com Input.dispatchMouseEvent.
 */
export const REACT_TARGET_SCRIPT = withHelpers(String.raw`
  const posts = __fb.posts();
  const pending = [];
  for (const post of posts) {
    const btn = __fb.reactButton(post);
    if (!btn) continue;
    if (__fb.isReacted(post)) continue;
    pending.push(btn);
  }
  if (pending.length === 0) return { ok: false, reason: 'todos já reagidos', total: posts.length };

  const btn = pending[0];
  btn.scrollIntoView({ block: 'center' });
  await __fb.sleep(300);
  const r = btn.getBoundingClientRect();
  return {
    ok: true,
    x: Math.round(r.x + r.width / 2),
    y: Math.round(r.y + r.height / 2),
    label: __fb.label(btn),
    pending: pending.length,
    total: posts.length,
  };
`)

/** Lê as opções do seletor aberto, com as coordenadas de cada uma. */
export const REACTION_OPTIONS_SCRIPT = withHelpers(String.raw`
  const options = __fb.reactionOptions();
  if (options.length === 0) return { ok: false, reason: 'seletor fechado', options: [] };
  return {
    ok: true,
    options: options.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        label: __fb.norm(el.getAttribute('aria-label')),
        x: Math.round(r.x + r.width / 2),
        y: Math.round(r.y + r.height / 2),
        w: Math.round(r.width),
        h: Math.round(r.height),
      };
    }),
  };
`)

/**
 * Confere o estado do post alvo depois da reação.
 *
 * `targetLabel` é o rótulo original ("Reagir com Curtir ao post de X"); o
 * post é localizado pelo sufixo "ao post de X", porque o prefixo muda.
 */
export function verifyReactionScript(targetLabel: string): string {
  return withHelpers(String.raw`
    const target = ${JSON.stringify(targetLabel || '')};
    const suffixMatch = target.match(/ao post de (.*)$/i);
    const subject = suffixMatch ? suffixMatch[1].trim().toLowerCase() : '';

    const labels = __fb.labeled().map((el) => __fb.label(el));

    if (subject) {
      const reacted = labels.find(
        (l) => /^remover /i.test(l) && l.toLowerCase().includes(subject),
      );
      if (reacted) return { reacted: true, label: reacted };
      const pending = labels.find(
        (l) => /^reagir com /i.test(l) && l.toLowerCase().includes(subject),
      );
      return { reacted: false, label: pending || null };
    }

    const anyReacted = labels.find((l) => /^remover /i.test(l));
    return { reacted: Boolean(anyReacted), label: anyReacted || null };
  `)
}

/** Fecha o seletor de reações, se estiver aberto. */
export const CLOSE_REACTIONS_SCRIPT = withHelpers(String.raw`
  const options = __fb.reactionOptions();
  if (options.length === 0) return false;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await __fb.sleep(150);
  document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  document.body.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  return true;
`)

/** Confere se o post mais recente ficou com reação aplicada. */
export const VERIFY_REACTED_SCRIPT = withHelpers(String.raw`
  const posts = __fb.posts();
  return posts.some((p) => __fb.isReacted(p));
`)

/**
 * Sorteia um story da bandeja para assistir.
 *
 * A bandeja começa com "Criar story" e "Seu story": clicar no primeiro link
 * `/stories/` abria o criador de story, que era contado como story assistido.
 * Aqui só entram os itens com rótulo "Story de X", e a escolha é sorteada.
 */
export function storyTrayScript(skipped: string[]): string {
  return withHelpers(String.raw`
    const skipped = new Set(${JSON.stringify(skipped)}.map((s) => String(s).toLowerCase()));
    const vh = window.innerHeight;

    function storyName(el) {
      const aria = __fb.label(el);
      const m = aria.match(/^story de\s+(.+)$/i) || aria.match(/^story by\s+(.+)$/i);
      return m ? m[1].trim() : '';
    }

    function isStory(el) {
      const href = el.getAttribute('href') || '';
      if (!/\/stories\//i.test(href)) return false;
      if (/\/stories\/create/i.test(href)) return false;
      if (/(ver seu story|seu story|your story|create story|criar story)/i.test(__fb.label(el))) return false;
      return Boolean(storyName(el));
    }

    function shuffle(list) {
      const copy = list.slice();
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    }

    const anchors = Array.from(document.querySelectorAll('a[href*="/stories/"]')).filter(isStory);
    const candidates = [];
    for (const el of anchors) {
      const name = storyName(el);
      if (!name) continue;
      if (skipped.has(name.toLowerCase())) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      candidates.push({ el, name, y: r.top });
    }

    // Prefere o que está na linha da bandeja, perto do topo do feed.
    const tray = candidates.filter((c) => c.y > -vh * 0.4 && c.y < vh * 0.9);
    const pool = shuffle(tray.length > 0 ? tray : candidates);

    if (pool.length === 0) {
      return {
        ok: false,
        reason: anchors.length > 0 ? 'todos os stories desta bandeja já foram vistos' : 'sem stories na bandeja',
        total: anchors.length,
      };
    }

    for (const candidate of pool) {
      try { candidate.el.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (err) {}
      await __fb.sleep(350);
      const r = candidate.el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (r.bottom <= 0 || r.top >= vh) continue;
      return {
        ok: true,
        name: candidate.name,
        x: Math.round(r.x + r.width / 2),
        y: Math.round(r.y + r.height / 2),
        total: anchors.length,
      };
    }

    return { ok: false, reason: 'story fora da tela', total: anchors.length };
  `)
}

/**
 * Estado do visualizador de stories.
 *
 * Dentro do visualizador os stories avançam por "Próximo cartão"; o rótulo
 * "Cartão do story N de M" diz onde estamos, o que permite contar quantos
 * stories foram realmente assistidos.
 */
export const STORY_VIEWER_SCRIPT = withHelpers(String.raw`
  const dialogs = Array.from(document.querySelectorAll('[role="dialog"]'));
  const viewer =
    dialogs.find((d) => /visualizador de stories|story viewer|stories/i.test(d.getAttribute('aria-label') || '')) ||
    dialogs.find((d) => d.querySelector('[aria-label^="Próximo cartão"], [aria-label^="Next card"], [aria-label^="Cartão do story"]'));
  if (!viewer) return { open: false, url: location.href };

  const labeled = Array.from(viewer.querySelectorAll('[aria-label]'));
  const cardEl = labeled.find((el) => /^(cart[aã]o do story|story card)\s*\d+/i.test(__fb.label(el)));
  const card = cardEl ? __fb.label(cardEl) : '';
  const m = card.match(/(\d+)\s*(?:de|of)\s*(\d+)/i);

  const nextBtn = labeled.find((el) => {
    const label = __fb.label(el);
    if (/anterior|previous|voltar/i.test(label)) return false;
    return /^(pr[oó]ximo cart[aã]o|pr[oó]ximo story|next card|next story)/i.test(label);
  });
  const closeBtn = labeled.find((el) => /^(fechar|close)$/i.test(__fb.label(el)));

  // Dono do story aberto: fica no cabeçalho, acima do cartão. O visualizador
  // segue sozinho para o próximo perfil, então o nome vem da tela atual.
  const cardHost = cardEl ? cardEl.parentElement || cardEl : null;
  const header = cardHost ? cardHost.parentElement || cardHost : null;
  const ownerScope = header || viewer;
  const ownerLink = Array.from(ownerScope.querySelectorAll('a[href]')).find((a) => {
    const href = a.getAttribute('href') || '';
    if (/\/stories\//i.test(href)) return false;
    if (/^\/$|^\/home\.php/i.test(href)) return false;
    return Boolean(__fb.norm(a.textContent));
  });
  const owner = ownerLink ? __fb.norm(ownerLink.textContent) : '';

  function point(el) {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  }

  return {
    open: true,
    url: location.href,
    card,
    index: m ? Number(m[1]) : 0,
    total: m ? Number(m[2]) : 0,
    owner,
    next: point(nextBtn),
    close: point(closeBtn),
  };
`)

/** Fecha o visualizador de stories, se estiver aberto. */
export const CLOSE_STORIES_SCRIPT = withHelpers(String.raw`
  const btn = __fb.labeled().find((el) => /^(fechar|close)$/i.test(__fb.label(el)));
  if (btn && __fb.tap(btn)) {
    await __fb.sleep(500);
  }
  if (!document.querySelector('[role="dialog"]')) return true;
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await __fb.sleep(400);
  return !document.querySelector('[role="dialog"]');
`)

/** Coleta links de perfis e páginas no feed, para a ação Visitar perfis. */
export const COLLECT_PROFILE_LINKS_SCRIPT = withHelpers(String.raw`
  return __fb.profileLinks();
`)

/** Verifica se a página atual está quebrada/indisponível. */
export const CHECK_BROKEN_PAGE_SCRIPT = withHelpers(String.raw`
  return { broken: __fb.isBrokenPage(), url: location.href };
`)

/** Volta ao feed: tenta "Ir para o Feed", depois o ícone de início. */
export const GO_HOME_SCRIPT = withHelpers(String.raw`
  const before = location.href;

  // Página de erro do Facebook oferece o botão "Ir para o Feed".
  if (__fb.isBrokenPage() && __fb.goToFeedButton()) {
    await __fb.sleep(2500);
    return { ok: !__fb.isBrokenPage(), url: location.href, broken: __fb.isBrokenPage(), via: 'feed-button' };
  }

  // Caso geral: ícone de início no header.
  if (__fb.goHome()) {
    await __fb.sleep(2500);
    return { ok: !__fb.isBrokenPage(), url: location.href, broken: __fb.isBrokenPage(), via: 'home-icon' };
  }

  return { ok: false, url: location.href, broken: __fb.isBrokenPage(), via: 'none', before };
`)

/**
 * Lista os botões "Seguir" disponíveis na página.
 *
 * Devolve as coordenadas para o motor clicar com mouse real, o que é mais
 * confiável do que clique sintético em elementos do Facebook.
 */
export const FIND_FOLLOW_BUTTONS_SCRIPT = withHelpers(String.raw`
  const buttons = __fb.followButtons();
  return {
    total: buttons.length,
    buttons: buttons.map((b) => ({ x: b.x, y: b.y, text: b.text })),
  };
`)

/** Conta quantos botões "Seguir" ainda restam na página. */
export const COUNT_FOLLOW_BUTTONS_SCRIPT = withHelpers(String.raw`
  return __fb.followButtons().length;
`)

/** Rola até o primeiro botão Seguir e devolve a coordenada visível. */
export const SCROLL_TO_FOLLOW_SCRIPT = withHelpers(String.raw`
  const result = __fb.scrollToFollowButton();
  await __fb.sleep(400);
  if (!result.ok) return result;
  const again = __fb.scrollToFollowButton();
  return again.ok ? again : result;
`)

/**
 * Estado do feed em relação a botões Seguir.
 *
 * visible conta os que estão na área visível; total conta todos na página,
 * inclusive fora da tela.
 */
export const FOLLOW_STATE_SCRIPT = withHelpers(String.raw`
  let total = 0;
  let visible = 0;
  for (const el of Array.from(document.querySelectorAll('[role="button"], button, [aria-label]'))) {
    const aria = __fb.label(el).toLowerCase();
    const text = __fb.norm(el.textContent).toLowerCase();
    const isFollow = /^(seguir|follow)$/.test(aria) || text === 'seguir' || text === 'follow';
    if (!isFollow) continue;
    if (/^seguindo|^following|deixar de seguir|unfollow/.test(aria)) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    total += 1;
    if (r.bottom > 0 && r.top < window.innerHeight) visible += 1;
  }
  return { total, visible };
`)

/** Aceita solicitações de amizade pendentes. */
export function acceptFriendRequestsScript(amount: number): string {
  return withHelpers(String.raw`
    const limit = ${Math.max(1, Math.round(amount))};
    let accepted = 0;
    for (const btn of __fb.labeled()) {
      if (accepted >= limit) break;
      if (!/^(confirmar|confirm|aceitar|accept)/i.test(__fb.label(btn))) continue;
      if (__fb.tap(btn)) accepted += 1;
    }
    return accepted;
  `)
}

/** Segue páginas sugeridas. */
export function followPagesScript(amount: number): string {
  return withHelpers(String.raw`
    const limit = ${Math.max(1, Math.round(amount))};
    let followed = 0;
    for (const btn of __fb.labeled()) {
      if (followed >= limit) break;
      if (!/^(seguir|follow)$/i.test(__fb.label(btn))) continue;
      if (__fb.tap(btn)) followed += 1;
    }
    return followed;
  `)
}

/**
 * Sorteia um post para comentar entre os que estão por perto.
 *
 * O feed era percorrido sempre do primeiro post para o próximo, o que gerava
 * comentários em posts seguidos. Aqui os candidatos próximos da área visível
 * são embaralhados, e a ação escolhe um deles. Quando não há nenhum por perto,
 * devolve `near: 0` para a ação rolar antes de tentar de novo.
 */
export function commentTargetScript(skipped: string[]): string {
  return withHelpers(String.raw`
    const skipped = new Set(${JSON.stringify(skipped)}.map((s) => String(s).toLowerCase()));
    const vh = window.innerHeight;

    function subjectOf(label) {
      const m = String(label || '').match(/(?:post de|post by|foto de|photo (?:of|by))\s+(.+?)(?:,\s*[\d.]|$)/i);
      return (m ? m[1] : String(label || '')).trim();
    }

    function isCommentButton(el) {
      return /^(comentar no post|comment on|deixe um coment[aá]rio|leave a comment)/i.test(__fb.label(el));
    }

    function shuffle(list) {
      const copy = list.slice();
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    }

    const buttons = __fb.labeled().filter(isCommentButton);
    const candidates = [];

    for (const el of buttons) {
      const label = __fb.label(el);
      const subject = subjectOf(label);
      if (skipped.has(subject.toLowerCase())) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      candidates.push({ el, label, subject, y: r.top });
    }

    // Só considera o que está perto da leitura atual: pular direto para um
    // post muito distante não parece comportamento humano. A janela é ampla
    // o bastante para haver escolha de verdade entre vários posts.
    const near = candidates.filter((c) => c.y > -vh * 0.5 && c.y < vh * 2.2);
    const pool = shuffle(near);

    if (pool.length === 0) {
      return {
        ok: false,
        reason: nearestReason(),
        near: 0,
        pending: candidates.length,
        total: buttons.length,
      };
    }

    function nearestReason() {
      return candidates.length > 0 ? 'sem post por perto' : 'sem botão de comentar';
    }

    for (const candidate of pool) {
      try { candidate.el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (err) {}
      await __fb.sleep(350);
      const r = candidate.el.getBoundingClientRect();
      if (r.width <= 0 || r.bottom <= 0 || r.top >= vh) continue;
      return {
        ok: true,
        label: candidate.label,
        subject: candidate.subject,
        x: Math.round(r.x + r.width / 2),
        y: Math.round(r.y + r.height / 2),
        near: pool.length,
        pending: candidates.length,
        total: buttons.length,
      };
    }

    return { ok: false, reason: 'botão de comentar fora da tela', near: 0, pending: candidates.length };
  `)
}

/** Caixa "Comente…" aberta depois do clique em Comentar. */
export const COMMENT_BOX_SCRIPT = withHelpers(String.raw`
  const boxes = Array.from(
    document.querySelectorAll('div[role="textbox"][contenteditable="true"]'),
  ).filter((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.height <= 0) return false;
    const hint = __fb.norm(
      (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('aria-placeholder') || ''),
    ).toLowerCase();
    return /comente|coment[aá]rio|comment|escreva|write a comment|leave a comment/.test(hint);
  });

  if (boxes.length === 0) return { ok: false, reason: 'sem caixa de comentário' };

  const box = boxes[0];
  try { box.scrollIntoView({ block: 'center' }); } catch (err) {}
  await __fb.sleep(200);
  const r = box.getBoundingClientRect();
  return {
    ok: true,
    text: __fb.norm(box.innerText),
    x: Math.round(r.x + Math.min(40, r.width / 2)),
    y: Math.round(r.y + r.height / 2),
  };
`)

/** Botão "Postar comentário", visível depois de digitar. */
export const COMMENT_SUBMIT_SCRIPT = withHelpers(String.raw`
  const btn = __fb.labeled().find((el) =>
    /^(postar coment[aá]rio|publicar coment[aá]rio|enviar coment[aá]rio|post comment|comment)$/i.test(
      __fb.label(el),
    ),
  );
  if (!btn) return { ok: false, reason: 'sem botão de postar' };
  if (btn.getAttribute('aria-disabled') === 'true') {
    return { ok: false, reason: 'botão de postar desativado' };
  }
  try { btn.scrollIntoView({ block: 'center' }); } catch (err) {}
  await __fb.sleep(150);
  const r = btn.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return { ok: false, reason: 'botão de postar invisível' };
  return {
    ok: true,
    label: __fb.label(btn),
    x: Math.round(r.x + r.width / 2),
    y: Math.round(r.y + r.height / 2),
  };
`)

/**
 * Digita o comentário na caixa já aberta.
 *
 * Usado como reserva quando a digitação nativa não preencheu o editor.
 */
export function commentScript(text: string): string {
  return withHelpers(String.raw`
    const wanted = ${JSON.stringify(text)};
    const box = Array.from(
      document.querySelectorAll('div[role="textbox"][contenteditable="true"]'),
    ).find((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 40 || r.height <= 0) return false;
      const hint = __fb.norm(
        (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('aria-placeholder') || ''),
      ).toLowerCase();
      return /comente|coment[aá]rio|comment|escreva|write a comment|leave a comment/.test(hint);
    });
    if (!box) return { ok: false, reason: 'sem caixa de comentário' };

    box.focus();
    try { box.click(); } catch (err) {}

    const current = __fb.norm(box.innerText);
    if (!current.includes(wanted)) {
      try {
        document.execCommand('selectAll', false, null);
        document.execCommand('insertText', false, wanted);
      } catch (err) {
        /* tenta o caminho seguinte */
      }
    }

    if (!__fb.norm(box.innerText).includes(wanted)) {
      box.textContent = wanted;
      box.dispatchEvent(new InputEvent('input', { bubbles: true, data: wanted, inputType: 'insertText' }));
    }

    const deadline = Date.now() + 2500;
    while (Date.now() < deadline) {
      if (__fb.norm(box.innerText).includes(wanted)) {
        return { ok: true, text: __fb.norm(box.innerText) };
      }
      await __fb.sleep(150);
    }
    return { ok: false, reason: 'texto não entrou na caixa', text: __fb.norm(box.innerText) };
  `)
}

/** Confirma que o comentário saiu da caixa e apareceu no post. */
export function commentVerifyScript(text: string): string {
  return withHelpers(String.raw`
    const wanted = ${JSON.stringify(text)};
    const box = Array.from(
      document.querySelectorAll('div[role="textbox"][contenteditable="true"]'),
    ).find((el) => el.getBoundingClientRect().width > 40);
    const boxText = box ? __fb.norm(box.innerText) : '';
    const stillDraft = Boolean(wanted) && boxText.includes(wanted);

    const labels = __fb.labeled().map((el) => __fb.label(el));
    const recent = labels.some((l) =>
      /h[aá] alguns segundos|just now|agora mesmo|coment[aá]rio de .+ h[aá] alguns/i.test(l),
    );
    const boxEmpty = !box || boxText.length === 0;

    // O texto do post pode repetir a frase do comentário. O sinal confiável
    // é o comentário recém-publicado, com a caixa já limpa.
    return {
      ok: !stillDraft && boxEmpty && recent,
      stillDraft,
      recent,
      boxEmpty,
      boxText,
    };
  `)
}

/**
 * Estado da tela depois de comentar.
 *
 * Clicar em Comentar tira o perfil do feed (post ou foto). A ação precisa
 * fechar essa visão antes da próxima interação.
 */
export const COMMENT_VIEW_SCRIPT = withHelpers(String.raw`
  const path = (location.pathname || '/').replace(/\/+$/, '') || '/';
  const home = path === '/' || path === '/home.php';
  const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => {
    const r = d.getBoundingClientRect();
    return r.width > 180 && r.height > 180;
  });
  const onFeed = home && dialogs.length === 0;

  const closes = __fb.labeled()
    .filter((el) => /^(fechar|close)$/i.test(__fb.label(el)))
    .map((el) => {
      const r = el.getBoundingClientRect();
      const inDialog = Boolean(el.closest('[role="dialog"]'));
      return {
        el,
        inDialog,
        x: Math.round(r.x + r.width / 2),
        y: Math.round(r.y + r.height / 2),
        w: r.width,
        h: r.height,
      };
    })
    .filter((c) => c.w > 0 && c.h > 0 && c.y >= 0 && c.y < window.innerHeight);

  closes.sort((a, b) => Number(b.inDialog) - Number(a.inDialog) || b.x - a.x);
  const close = closes[0] || null;

  return {
    onFeed,
    url: location.href,
    close: close ? { x: close.x, y: close.y, inDialog: close.inDialog } : null,
  };
`)

/**
 * Sorteia um botão "Adicionar aos amigos" visível.
 *
 * O Facebook não usa o rótulo "Adicionar amigo". Os rótulos reais são
 * "Adicionar aos amigos" e "Adicionar NOME aos amigos". Cada pessoa ainda
 * aparece com dois botões iguais, então a busca fica pelo nome e pelo texto
 * visível.
 */
export function addFriendTargetScript(skipped: string[]): string {
  return withHelpers(String.raw`
    const skipped = new Set(${JSON.stringify(skipped)}.map((s) => String(s).toLowerCase()));
    const vh = window.innerHeight;
    const vw = window.innerWidth;

    function nameOf(el) {
      const aria = __fb.label(el);
      const m = aria.match(/^adicionar\s+(.+?)\s+aos amigos$/i) ||
        aria.match(/^add\s+(.+?)\s+as (?:a )?friend$/i);
      if (m) return m[1].trim();
      return '';
    }

    function isAddFriend(el) {
      const aria = __fb.label(el).toLowerCase();
      const text = __fb.norm(el.textContent).toLowerCase();
      if (/cancelar pedido|pedido enviado|cancel request|request sent/i.test(aria + ' ' + text)) {
        return false;
      }
      return /^adicionar\s+.+\s+aos amigos$/.test(aria) ||
        /^adicionar aos amigos$/.test(aria) ||
        /^adicionar amigo$/.test(aria) ||
        /^add friend$/.test(aria) ||
        /^add\s+.+\s+as (?:a )?friend$/.test(aria) ||
        text === 'adicionar aos amigos' ||
        text === 'add friend';
    }

    function shuffle(list) {
      const copy = list.slice();
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    }

    const seen = new Set();
    const candidates = [];
    for (const el of Array.from(document.querySelectorAll('[role="button"], button, [aria-label]'))) {
      if (!isAddFriend(el)) continue;
      const name = nameOf(el) || __fb.norm(el.getAttribute('aria-label') || '');
      if (!name) continue;
      const key = name.toLowerCase();
      if (skipped.has(key) || seen.has(key)) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      // Prefere o botão com o texto visível "Adicionar aos amigos".
      const hasText = /adicionar aos amigos|add friend/i.test(__fb.norm(el.textContent));
      seen.add(key);
      candidates.push({ el, name, hasText, y: r.top });
    }

    const near = candidates.filter((c) => c.y > -vh * 0.4 && c.y < vh * 1.6);
    const pool = shuffle(near.length > 0 ? near : candidates);

    if (pool.length === 0) {
      return {
        ok: false,
        reason: candidates.length > 0 ? 'sem sugestão por perto' : 'sem botão de adicionar amigos',
        pending: candidates.length,
      };
    }

    for (const candidate of pool) {
      try { candidate.el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (err) {}
      await __fb.sleep(350);
      const r = candidate.el.getBoundingClientRect();
      if (r.width <= 0 || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
      return {
        ok: true,
        name: candidate.name,
        x: Math.round(r.x + r.width / 2),
        y: Math.round(r.y + r.height / 2),
        pending: candidates.length,
      };
    }

    return { ok: false, reason: 'botão de adicionar amigos fora da tela', pending: candidates.length };
  `)
}

/** Confere se o pedido de amizade foi enviado para a pessoa. */
export function addFriendConfirmScript(name: string): string {
  return withHelpers(String.raw`
    const wanted = ${JSON.stringify(name || '')}.trim().toLowerCase();
    if (!wanted) return { ok: false };

    const labels = __fb.labeled().map((el) => __fb.label(el).toLowerCase());
    const cancelled = labels.some((l) =>
      l.includes(wanted) && /cancelar pedido|cancel request/.test(l),
    );
    const stillOpen = labels.some((l) =>
      l.includes(wanted) && /adicionar .+ aos amigos|add .+ as (?:a )?friend|add friend/.test(l),
    );

    const body = String(document.body ? document.body.innerText : '').toLowerCase();
    const sentNearby = body.includes(wanted) && /pedido enviado|request sent/.test(body);

    return {
      ok: cancelled || (sentNearby && !stillOpen),
      cancelled,
      stillOpen,
      sentNearby,
    };
  `)
}

/**
 * Sorteia um post para compartilhar entre os que estão por perto.
 *
 * O script antigo percorria os posts na ordem do feed e compartilhava o
 * primeiro, depois o segundo, em sequência. Aqui os botões próximos da
 * leitura atual são embaralhados, e a ação escolhe um deles.
 */
export function shareTargetScript(skipped: string[]): string {
  return withHelpers(String.raw`
    const skipped = new Set(${JSON.stringify(skipped)}.map((s) => String(s).toLowerCase()));
    const vh = window.innerHeight;

    function subjectOf(label) {
      const m = String(label || '').match(/(?:post de|post by|foto de|photo (?:of|by))\s+(.+?)(?:,\s*[\d.]|$)/i);
      return (m ? m[1] : String(label || '')).trim();
    }

    function isShareButton(el) {
      return /^(compartilhar o post|compartilhar|share)/i.test(__fb.label(el));
    }

    function shuffle(list) {
      const copy = list.slice();
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    }

    const buttons = __fb.labeled().filter(isShareButton);
    const candidates = [];
    for (const el of buttons) {
      const label = __fb.label(el);
      const subject = subjectOf(label);
      if (!subject) continue;
      if (skipped.has(subject.toLowerCase())) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      candidates.push({ el, label, subject, y: r.top });
    }

    const near = candidates.filter((c) => c.y > -vh * 0.5 && c.y < vh * 2.2);
    const pool = shuffle(near);

    if (pool.length === 0) {
      return {
        ok: false,
        reason: candidates.length > 0 ? 'sem post por perto' : 'sem botão de compartilhar',
        pending: candidates.length,
        total: buttons.length,
      };
    }

    for (const candidate of pool) {
      try { candidate.el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (err) {}
      await __fb.sleep(350);
      const r = candidate.el.getBoundingClientRect();
      if (r.width <= 0 || r.bottom <= 0 || r.top >= vh) continue;
      return {
        ok: true,
        label: candidate.label,
        subject: candidate.subject,
        x: Math.round(r.x + r.width / 2),
        y: Math.round(r.y + r.height / 2),
        pending: candidates.length,
        total: buttons.length,
      };
    }

    return { ok: false, reason: 'botão de compartilhar fora da tela', pending: candidates.length };
  `)
}

/** Botão "Compartilhar agora" do diálogo de compartilhamento. */
export const SHARE_NOW_SCRIPT = withHelpers(String.raw`
  const btn = __fb.labeled().find((el) =>
    /^(compartilhar agora|share now|publicar agora)$/i.test(__fb.label(el)),
  );
  if (!btn) return { ok: false, reason: 'sem botão compartilhar agora' };
  try { btn.scrollIntoView({ block: 'center' }); } catch (err) {}
  await __fb.sleep(150);
  const r = btn.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return { ok: false, reason: 'botão compartilhar agora invisível' };
  return {
    ok: true,
    label: __fb.label(btn),
    x: Math.round(r.x + r.width / 2),
    y: Math.round(r.y + r.height / 2),
  };
`)

/** Confere se o diálogo de compartilhamento fechou depois de publicar. */
export const SHARE_CONFIRM_SCRIPT = withHelpers(String.raw`
  const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')).filter((d) => {
    const text = ((d.getAttribute('aria-label') || '') + ' ' + (d.innerText || '')).toLowerCase();
    return /compartilhar agora|share now|diga algo sobre isto|say something about this/.test(text);
  });
  const stillOpen = dialogs.some((d) => d.getBoundingClientRect().width > 180);
  const body = String(document.body ? document.body.innerText : '').toLowerCase();
  const toasted = /compartilhado|shared to|publicado no seu feed|posted to your feed/.test(body);
  return { ok: !stillOpen, stillOpen, toasted };
`)

/** Fecha o diálogo de compartilhamento, se estiver aberto. */
export const CLOSE_SHARE_SCRIPT = withHelpers(String.raw`
  const dialog = Array.from(document.querySelectorAll('[role="dialog"]')).find((d) => {
    const text = ((d.getAttribute('aria-label') || '') + ' ' + (d.innerText || '')).toLowerCase();
    return /compartilhar agora|share now|diga algo sobre isto|say something about this/.test(text);
  });
  if (!dialog) return true;
  const close = Array.from(dialog.querySelectorAll('[aria-label]')).find((el) =>
    /^(fechar|close)$/i.test(__fb.label(el)),
  );
  if (close && __fb.tap(close)) {
    await __fb.sleep(400);
    return true;
  }
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await __fb.sleep(300);
  return true;
`)

/** Explora o Marketplace rolando por alguns segundos. */
export function marketplaceScript(durationSeconds: number): string {
  return withHelpers(String.raw`
    const deadline = Date.now() + ${Math.round(durationSeconds * 1000)};
    let steps = 0;
    while (Date.now() < deadline) {
      window.scrollBy({ top: 300 + Math.floor(Math.random() * 500), behavior: 'smooth' });
      steps += 1;
      await __fb.sleep(900 + Math.floor(Math.random() * 1400));
    }
    return steps;
  `)
}
