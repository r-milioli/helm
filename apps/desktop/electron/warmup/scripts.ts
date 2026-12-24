/**
 * Helpers de DOM injetados nas páginas do Facebook.
 *
 * Todas as funções abaixo rodam dentro da página (via `Runtime.evaluate`),
 * por isso são convertidas para string. Nada de sintaxe que o parser da
 * página não aceite: apenas JavaScript clássico.
 */

/** Monta o script de scroll da ação, já com o filtro de feed principal. */
export function scrollFeedScript(durationSeconds: number): string {
  return `(async () => {
    const deadline = Date.now() + ${Math.round(durationSeconds * 1000)};
    const feed = document.querySelector('div[role="feed"]') || document.scrollingElement;
    let steps = 0;
    while (Date.now() < deadline) {
      const step = 260 + Math.floor(Math.random() * 480);
      const target = feed === document.scrollingElement ? window : feed;
      target.scrollBy({ top: step, behavior: 'smooth' });
      steps += 1;
      const pause = 700 + Math.floor(Math.random() * 1500);
      await new Promise((r) => setTimeout(r, pause));
      if (Math.random() < 0.06) {
        target.scrollTo({ top: 0, behavior: 'smooth' });
        await new Promise((r) => setTimeout(r, 1200 + Math.floor(Math.random() * 1400)));
      }
    }
    return steps;
  })()`
}

/** Conta quantos posts existem no feed visível. */
export const COUNT_POSTS_SCRIPT = `(() => {
  const posts = document.querySelectorAll('div[role="article"]');
  return posts.length;
})()`

/**
 * Clica em "Curtir" em até `amount` posts do feed.
 * Cada post só é curtido se ainda não estiver curtido.
 */
export function likePostsScript(amount: number): string {
  return `(() => {
    const limit = ${Math.max(1, Math.round(amount))};
    const posts = Array.from(document.querySelectorAll('div[role="article"]'));
    let liked = 0;
    const details = [];
    for (const post of posts) {
      if (liked >= limit) break;
      const buttons = Array.from(post.querySelectorAll('div[role="button"], span[role="button"]'));
      const likeBtn = buttons.find((b) => {
        const label = (b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '');
        return /^curtir$|^like$/i.test(label.trim());
      });
      if (!likeBtn) continue;
      likeBtn.click();
      liked += 1;
      details.push('post');
    }
    return { liked, details };
  })()`
}

/**
 * Aplica uma reação em posts do feed. `reaction` é o rótulo acessível
 * em português ou inglês (Amei/Love, Haha, Uau/Wow, Triste/Sad, Grr/Angry).
 */
export function reactPostsScript(amount: number, reaction: string): string {
  return `(async () => {
    const limit = ${Math.max(1, Math.round(amount))};
    const reaction = ${JSON.stringify(reaction)};
    const posts = Array.from(document.querySelectorAll('div[role="article"]'));
    let reacted = 0;
    for (const post of posts) {
      if (reacted >= limit) break;
      const buttons = Array.from(post.querySelectorAll('div[role="button"], span[role="button"]'));
      const likeBtn = buttons.find((b) => {
        const label = (b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '');
        return /^curtir$|^like$/i.test(label.trim());
      });
      if (!likeBtn) continue;
      likeBtn.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
      likeBtn.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 400 + Math.floor(Math.random() * 500)));
      const picker = document.querySelector('div[role="dialog"], div[aria-label*="reações" i], div[aria-label*="reactions" i]');
      const options = Array.from((picker || document).querySelectorAll('div[role="button"], span[role="button"]'));
      const option = options.find((o) => {
        const label = (o.getAttribute('aria-label') || '') + ' ' + (o.textContent || '');
        return new RegExp(reaction, 'i').test(label);
      });
      if (option) {
        option.click();
        reacted += 1;
      } else {
        likeBtn.click();
        reacted += 1;
      }
      await new Promise((r) => setTimeout(r, 500 + Math.floor(Math.random() * 900)));
    }
    return reacted;
  })()`
}

/** Abre o primeiro story disponível no topo do feed. */
export const OPEN_STORIES_SCRIPT = `(() => {
  const links = Array.from(document.querySelectorAll('a[href*="/stories/"]'));
  if (links.length === 0) return false;
  links[0].click();
  return true;
})()`

/** Avança para o próximo story. */
export const NEXT_STORY_SCRIPT = `(() => {
  const btn = document.querySelector('div[aria-label*="Próximo" i], div[aria-label*="Next" i], div[aria-label*="Avançar" i]');
  if (!btn) return false;
  btn.click();
  return true;
})()`

/** Fecha o visualizador de stories. */
export const CLOSE_STORIES_SCRIPT = `(() => {
  const btn = document.querySelector('div[aria-label*="Fechar" i], div[aria-label*="Close" i]');
  if (btn) { btn.click(); return true; }
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  return false;
})()`

/** Coleta links de perfis visíveis no feed para a ação Visitar perfis. */
export const COLLECT_PROFILE_LINKS_SCRIPT = `(() => {
  const seen = new Set();
  const links = [];
  for (const a of document.querySelectorAll('a[href*="facebook.com/"], a[href^="/"]')) {
    const href = a.getAttribute('href') || '';
    if (!/^\\/?[A-Za-z0-9._-]+\\/?$/.test(href.replace('https://www.facebook.com/', ''))) continue;
    const clean = href.split('?')[0];
    if (clean.includes('/stories') || clean.includes('/watch') || clean.includes('/reels')) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    links.push(clean);
    if (links.length >= 30) break;
  }
  return links;
})()`

/** Aceita solicitações de amizade pendentes na página atual. */
export function acceptFriendRequestsScript(amount: number): string {
  return `(() => {
    const limit = ${Math.max(1, Math.round(amount))};
    const buttons = Array.from(document.querySelectorAll('div[role="button"], span[role="button"]'));
    const confirm = buttons.filter((b) => {
      const label = (b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '');
      return /confirmar|confirm|aceitar|accept/i.test(label.trim());
    });
    let accepted = 0;
    for (const btn of confirm) {
      if (accepted >= limit) break;
      btn.click();
      accepted += 1;
    }
    return accepted;
  })()`
}

/** Segue páginas sugeridas na página atual. */
export function followPagesScript(amount: number): string {
  return `(() => {
    const limit = ${Math.max(1, Math.round(amount))};
    const buttons = Array.from(document.querySelectorAll('div[role="button"], span[role="button"]'));
    const follow = buttons.filter((b) => {
      const label = (b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '');
      return /^seguir$|^follow$/i.test(label.trim());
    });
    let followed = 0;
    for (const btn of follow) {
      if (followed >= limit) break;
      btn.click();
      followed += 1;
    }
    return followed;
  })()`
}

/** Escreve um comentário no primeiro campo de comentário disponível. */
export function commentScript(text: string): string {
  return `(() => {
    const boxes = Array.from(document.querySelectorAll('div[role="textbox"][contenteditable="true"]'));
    if (boxes.length === 0) return false;
    const box = boxes[0];
    box.focus();
    box.textContent = ${JSON.stringify(text)};
    box.dispatchEvent(new InputEvent('input', { bubbles: true }));
    return true;
  })()`
}

/** Envia o comentário já digitado. */
export const SUBMIT_COMMENT_SCRIPT = `(() => {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  return true;
})()`

/** Envia solicitações de amizade para perfis sugeridos. */
export function addFriendsScript(amount: number): string {
  return `(() => {
    const limit = ${Math.max(1, Math.round(amount))};
    const buttons = Array.from(document.querySelectorAll('div[role="button"], span[role="button"]'));
    const add = buttons.filter((b) => {
      const label = (b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '');
      return /adicionar amigo|add friend/i.test(label.trim());
    });
    let sent = 0;
    for (const btn of add) {
      if (sent >= limit) break;
      btn.click();
      sent += 1;
    }
    return sent;
  })()`
}

/** Compartilha publicações do feed. */
export function sharePostsScript(amount: number): string {
  return `(async () => {
    const limit = ${Math.max(1, Math.round(amount))};
    const posts = Array.from(document.querySelectorAll('div[role="article"]'));
    let shared = 0;
    for (const post of posts) {
      if (shared >= limit) break;
      const buttons = Array.from(post.querySelectorAll('div[role="button"], span[role="button"]'));
      const shareBtn = buttons.find((b) => {
        const label = (b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '');
        return /compartilhar|share/i.test(label.trim());
      });
      if (!shareBtn) continue;
      shareBtn.click();
      await new Promise((r) => setTimeout(r, 900 + Math.floor(Math.random() * 700)));
      const options = Array.from(document.querySelectorAll('div[role="dialog"] div[role="button"], div[role="dialog"] span[role="button"]'));
      const now = options.find((o) => {
        const label = (o.getAttribute('aria-label') || '') + ' ' + (o.textContent || '');
        return /compartilhar agora|share now|publicar/i.test(label.trim());
      });
      if (now) {
        now.click();
        shared += 1;
      } else {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      }
      await new Promise((r) => setTimeout(r, 700 + Math.floor(Math.random() * 900)));
    }
    return shared;
  })()`
}

/** Explorar itens do Marketplace, rolando por alguns segundos. */
export function marketplaceScript(durationSeconds: number): string {
  return `(async () => {
    const deadline = Date.now() + ${Math.round(durationSeconds * 1000)};
    let steps = 0;
    while (Date.now() < deadline) {
      window.scrollBy({ top: 300 + Math.floor(Math.random() * 500), behavior: 'smooth' });
      steps += 1;
      await new Promise((r) => setTimeout(r, 900 + Math.floor(Math.random() * 1400)));
    }
    return steps;
  })()`
}
