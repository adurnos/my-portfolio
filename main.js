(() => {
  'use strict';

  const root = document.documentElement;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const forcedColors = window.matchMedia('(forced-colors: active)');

  let disposeScroll = () => {};
  const configureScroll = () => {
    disposeScroll();
    if (!finePointer.matches || reducedMotion.matches) return;

    let target = window.scrollY;
    let current = target;
    let writtenPosition = current;
    let velocity = 0;
    let frame = 0;
    let previousTime = 0;
    const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    const stop = () => {
      window.cancelAnimationFrame(frame);
      frame = 0;
      previousTime = 0;
      velocity = 0;
      current = target = writtenPosition = window.scrollY;
    };

    const tick = (time) => {
      const elapsed = previousTime ? Math.min(time - previousTime, 50) : 16.67;
      previousTime = time;
      target = Math.max(0, Math.min(target, maxScroll()));
      const dt = elapsed / 1000;

      const stiffness = 8;
      const offset = current - target;
      const spring = (velocity + stiffness * offset) * dt;
      const decay = Math.exp(-stiffness * dt);
      current = target + (offset + spring) * decay;
      velocity = (velocity - stiffness * spring) * decay;

      if (Math.abs(target - current) < .5 && Math.abs(velocity) < 5) {
        window.scrollTo(0, target);
        stop();
        return;
      }

      window.scrollTo(0, current);
      writtenPosition = window.scrollY;
      frame = window.requestAnimationFrame(tick);
    };

    const wheel = (event) => {
      if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        stop();
        return;
      }
      let element = event.target instanceof Element ? event.target : null;
      while (element && element !== document.body) {
        if (element === document.activeElement && element.matches('input, textarea, select, [contenteditable="true"]')) {
          stop();
          return;
        }
        const style = getComputedStyle(element);
        if (/(auto|scroll)/.test(style.overflowY) && element.scrollHeight > element.clientHeight) {
          stop();
          return;
        }
        element = element.parentElement;
      }

      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1);
      if (!delta) return;
      if (!frame) {
        current = target = window.scrollY;
        velocity = 0;
      }
      if (Math.sign(delta) !== Math.sign(target - current)) {
        target = current;
        velocity = 0;
      }
      const next = Math.max(0, Math.min(target + delta, maxScroll()));
      if (next === current && !frame) return;
      event.preventDefault();
      target = next;
      if (!frame) frame = window.requestAnimationFrame(tick);
    };

    const nativeScroll = () => {
      if (!frame) {
        current = target = window.scrollY;
        return;
      }
      if (Math.abs(window.scrollY - writtenPosition) > 3) stop();
    };
    const key = (event) => {
      if (['Tab', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) stop();
    };
    const visibility = () => {
      if (document.hidden) stop();
    };

    window.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('scroll', nativeScroll, { passive: true });
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', stop, { passive: true });
    window.addEventListener('touchstart', stop, { passive: true });
    window.addEventListener('resize', stop);
    window.addEventListener('blur', stop);
    document.addEventListener('focusin', stop);
    document.addEventListener('visibilitychange', visibility);

    disposeScroll = () => {
      stop();
      window.removeEventListener('wheel', wheel);
      window.removeEventListener('scroll', nativeScroll);
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', stop);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('resize', stop);
      window.removeEventListener('blur', stop);
      document.removeEventListener('focusin', stop);
      document.removeEventListener('visibilitychange', visibility);
    };
  };

  configureScroll();
  finePointer.addEventListener('change', configureScroll);
  reducedMotion.addEventListener('change', configureScroll);

  document.querySelectorAll('[data-year]').forEach((element) => {
    element.textContent = String(new Date().getFullYear());
  });

  const contactJump = document.querySelector('.hero-cta');
  const contactSection = document.querySelector('#contact');
  if (contactJump && contactSection) {
    contactJump.addEventListener('click', (event) => {
      event.preventDefault();
      contactSection.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
      contactSection.focus({ preventScroll: true });
    });
  }

  const form = document.querySelector('.contact-form');
  if (form) {
    const button = form.querySelector('button[type="submit"]');
    const buttonLabel = button?.querySelector('.button-label');
    const status = form.querySelector('.form-status');
    const fields = Array.from(form.querySelectorAll('[required]'));
    let pending = false;
    let successTimeout;

    const setPending = (value) => {
      pending = value;
      button.disabled = value;
      button.setAttribute('aria-disabled', String(value));
      form.setAttribute('aria-busy', String(value));
      if (buttonLabel) buttonLabel.textContent = value ? 'SENDING' : 'SEND MESSAGE';
    };

    fields.forEach((field) => {
      field.addEventListener('input', () => {
        window.clearTimeout(successTimeout);
        successTimeout = undefined;
        field.setCustomValidity('');
        status.textContent = '';
      });
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (pending) return;
      window.clearTimeout(successTimeout);
      successTimeout = undefined;

      fields.forEach((field) => {
        field.setCustomValidity(field.value.trim() ? '' : 'Please enter more than spaces.');
      });
      if (!form.reportValidity()) return;
      if (!navigator.onLine) {
        status.textContent = 'You appear to be offline. Reconnect and try again. Your message is still here.';
        return;
      }

      setPending(true);
      status.textContent = 'Sending your message...';
      try {
        const response = await fetch('https://formsubmit.co/ajax/developer@liamhuang.dev', {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: new FormData(form),
        });
        let result;
        try {
          result = await response.json();
        } catch {
          throw new Error('The form service returned an unreadable response.');
        }
        if (!response.ok || (result?.success !== true && result?.success !== 'true')) {
          const message = typeof result?.message === 'string' ? result.message : '';
          throw new Error(message || 'The form service could not send your message.');
        }
        form.reset();
        status.textContent = 'Thanks. Your message has been sent.';
        successTimeout = window.setTimeout(() => {
          status.textContent = '';
          successTimeout = undefined;
        }, 3000);
      } catch (error) {
        status.textContent = error instanceof TypeError
          ? 'Your message could not be sent. Check your connection and try again, or email developer@liamhuang.dev.'
          : `${error.message} You can try again or email developer@liamhuang.dev.`;
      } finally {
        setPending(false);
      }
    });
  }

  const header = document.querySelector('.site-header');
  if (header) {
    let lastY = window.scrollY;
    let hidden = false;

    const setHidden = (value) => {
      if (hidden === value) return;
      hidden = value;
      header.classList.toggle('is-hidden', value);
    };

    const updateHeader = () => {
      const y = Math.max(0, window.scrollY);
      const delta = y - lastY;

      if (reducedMotion.matches || y < 72 || header.contains(document.activeElement)) {
        setHidden(false);
        lastY = y;
        return;
      }
      if (Math.abs(delta) < 3) return;
      setHidden(delta > 0);
      lastY = y;
    };

    header.addEventListener('focusin', () => setHidden(false));
    window.addEventListener('scroll', updateHeader, { passive: true });
    window.addEventListener('resize', updateHeader);
    reducedMotion.addEventListener('change', updateHeader);

    const wordmark = header.querySelector('.wordmark');
    const paper = { r: 248, g: 248, b: 245 };
    const ink = { r: 27, g: 27, b: 25 };
    const parseColor = (value) => {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(/[,/ ]+/).filter(Boolean).map(Number);
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    };
    const luminance = (color) => {
      const channel = (value) => {
        const v = value / 255;
        return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
      };
      return .2126 * channel(color.r) + .7152 * channel(color.g) + .0722 * channel(color.b);
    };
    const contrast = (a, b) => {
      const first = luminance(a);
      const second = luminance(b);
      return (Math.max(first, second) + .05) / (Math.min(first, second) + .05);
    };
    const backgroundAt = (x, y) => {
      const stack = document.elementsFromPoint(x, y);
      for (const element of stack) {
        if (header.contains(element)) continue;
        const color = parseColor(getComputedStyle(element).backgroundColor);
        if (!color || color.a <= 0) continue;
        if (color.a >= 1) return color;
        return {
          r: color.r * color.a + paper.r * (1 - color.a),
          g: color.g * color.a + paper.g * (1 - color.a),
          b: color.b * color.a + paper.b * (1 - color.a),
        };
      }
      return paper;
    };
    let contrastFrame = 0;
    const updateContrast = () => {
      contrastFrame = 0;
      if (!wordmark) return;
      const box = wordmark.getBoundingClientRect();
      if (box.bottom < 0) return;
      const y = Math.max(1, box.top + box.height / 2);
      const samples = [box.left + 2, box.left + box.width / 2, box.right - 2].map((x) => backgroundAt(x, y));
      const onInk = Math.min(...samples.map((color) => contrast(color, ink)));
      const onPaper = Math.min(...samples.map((color) => contrast(color, paper)));
      header.classList.toggle('is-inverted', onPaper > onInk);
    };
    const scheduleContrast = () => {
      if (!contrastFrame) contrastFrame = window.requestAnimationFrame(updateContrast);
    };

    window.addEventListener('scroll', scheduleContrast, { passive: true });
    window.addEventListener('resize', scheduleContrast);
    header.addEventListener('transitionend', scheduleContrast);
    window.addEventListener('load', scheduleContrast, { once: true });
    if (document.fonts) document.fonts.ready.then(scheduleContrast);
    updateHeader();
    updateContrast();
  }

  const setupWordReveal = (gsap, ScrollTrigger) => {
    const originalParagraphs = [];
    const words = [];

    gsap.utils.toArray('.about-copy .scroll-copy').forEach((paragraph) => {
      const text = paragraph.textContent;
      originalParagraphs.push({ paragraph, text });
      const fragment = document.createDocumentFragment();

      text.split(/(\s+)/).forEach((part) => {
        if (/^\s+$/.test(part)) {
          fragment.append(document.createTextNode(part));
        } else if (part) {
          const word = document.createElement('span');
          word.className = 'reveal-word';
          word.textContent = part;
          words.push(word);
          fragment.append(word);
        }
      });
      paragraph.replaceChildren(fragment);
    });

    let wordTrigger;
    if (words.length) {
      let revealed = 0;
      const renderWords = (progress) => {
        const next = Math.min(words.length, Math.round(progress * words.length));
        while (revealed < next) words[revealed++].classList.add('is-read');
        while (revealed > next) words[--revealed].classList.remove('is-read');
      };

      wordTrigger = ScrollTrigger.create({
        trigger: '.about',
        start: 'center center',
        end: () => `+=${Math.max(window.innerHeight * 1.2, words.length * 16)}`,
        pin: true,
        pinSpacing: true,
        anticipatePin: 1,
        refreshPriority: 1,
        invalidateOnRefresh: true,
        onUpdate: (self) => renderWords(self.progress),
        onRefresh: (self) => renderWords(self.progress),
      });
    }

    return () => {
      wordTrigger?.kill();
      originalParagraphs.forEach(({ paragraph, text }) => {
        paragraph.textContent = text;
      });
    };
  };

  const setupSelectedWork = (gsap) => {
    const originalText = [];
    const wrapWords = (element) => {
      const text = element.textContent;
      const fragment = document.createDocumentFragment();
      text.split(/(\s+)/).forEach((part) => {
        if (/^\s+$/.test(part)) {
          fragment.append(document.createTextNode(part));
        } else if (part) {
          const word = document.createElement('span');
          word.className = 'motion-word';
          word.textContent = part;
          fragment.append(word);
        }
      });
      element.replaceChildren(fragment);
      originalText.push({ element, text });
      return Array.from(element.querySelectorAll('.motion-word'));
    };
    const maskWord = (word) => {
      const mask = document.createElement('span');
      mask.className = 'mask-word';
      word.before(mask);
      mask.append(word);
      return word;
    };

    const heading = document.querySelector('.work h2');
    if (heading) {
      const words = wrapWords(heading).map(maskWord);
      gsap.fromTo(words, { yPercent: 118 }, {
        yPercent: 0,
        duration: 1.15,
        stagger: .11,
        ease: 'expo.out',
        scrollTrigger: { trigger: heading, start: 'top 88%', toggleActions: 'play none none reverse' },
      });
    }

    gsap.utils.toArray('.project').forEach((project, index) => {
      const captionWords = [];
      project.querySelectorAll('.project-caption h3, .project-caption p').forEach((element) => {
        captionWords.push(...wrapWords(element).map(maskWord));
      });
      gsap.fromTo(project, { yPercent: 18, scale: .93, opacity: 0 }, {
        yPercent: 0,
        scale: 1,
        opacity: 1,
        duration: 1.35,
        delay: index * .12,
        ease: 'expo.out',
        scrollTrigger: { trigger: project, start: 'top 90%', toggleActions: 'play none none reverse' },
      });
      gsap.fromTo(captionWords, { yPercent: 112 }, {
        yPercent: 0,
        duration: .9,
        stagger: .05,
        ease: 'expo.out',
        scrollTrigger: { trigger: project, start: 'top 78%', toggleActions: 'play none none reverse' },
      });
    });

    return () => {
      originalText.forEach(({ element, text }) => {
        element.textContent = text;
      });
    };
  };

  const setupSectionSymbols = (gsap) => {
    const symbols = gsap.utils.toArray('.section-symbol');
    const headingFor = (symbol) => symbol.closest('.section-heading') || symbol.parentElement;

    symbols.forEach((symbol) => {
      gsap.fromTo(symbol, { opacity: 0 }, {
        opacity: 1,
        duration: .8,
        ease: 'power3.out',
        scrollTrigger: { trigger: headingFor(symbol), start: 'top 85%', toggleActions: 'play none none reverse' },
      });
    });

    const spinMedia = gsap.matchMedia();
    spinMedia.add('(min-width: 361px)', () => {
      symbols.forEach((symbol) => {
        const mirrored = symbol.classList.contains('section-symbol-right');
        gsap.fromTo(symbol, { rotation: 0, rotationY: -16, rotationX: 12, y: 0 }, {
          rotation: mirrored ? -360 : 360,
          rotationY: mirrored ? 28 : -32,
          rotationX: -12,
          y: mirrored ? -45 : 45,
          ease: 'none',
          scrollTrigger: { trigger: headingFor(symbol), start: 'top bottom', end: 'bottom top', scrub: .35 },
        });
      });
    });
  };

  const setupContactReveal = (gsap) => {
    const form = document.querySelector('.contact-form');
    if (!form) return;
    gsap.fromTo(form, { y: 34, opacity: 0 }, {
      y: 0,
      opacity: 1,
      duration: .9,
      ease: 'power3.out',
      scrollTrigger: { trigger: form, start: 'top 88%', toggleActions: 'play none none reverse' },
    });
  };

  let entrancePlayed = false;

  if (window.gsap && window.ScrollTrigger) {
    const { gsap, ScrollTrigger } = window;
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();

    media.add('(prefers-reduced-motion: no-preference)', () => {
      if (!entrancePlayed) {
        entrancePlayed = true;
        const entrance = gsap.timeline();
        entrance.fromTo('.hero h1 span', { y: 32, opacity: 0 }, { y: 0, opacity: 1, duration: .85, stagger: .08, ease: 'sine.out', clearProps: 'opacity' }, 0);
        entrance.fromTo('.wordmark', { opacity: 0 }, { opacity: 1, duration: .7, ease: 'sine.out', clearProps: 'opacity' }, 0);
        entrance.fromTo('.hero-symbol', { opacity: 0 }, { opacity: 1, duration: .8, stagger: .08, ease: 'sine.out', clearProps: 'opacity' }, .125);
        entrance.fromTo('.hero-foot', { opacity: 0 }, { opacity: 1, duration: .6, ease: 'sine.out', clearProps: 'opacity' }, .3);
      } else {
        gsap.set(['.hero h1 span', '.wordmark', '.hero-symbol', '.hero-foot'], { clearProps: 'all' });
      }
      const spinOnScroll = (selector, trigger, start = 'top top', end = 'bottom top') => {
        gsap.utils.toArray(selector).forEach((symbol, index) => {
          gsap.fromTo(symbol, { rotation: 0, rotationY: -16, rotationX: 12, y: 0 }, {
            rotation: index ? -360 : 360,
            rotationY: index ? 28 : -32,
            rotationX: -12,
            y: index ? -45 : 45,
            ease: 'none',
            scrollTrigger: { trigger, start, end, scrub: .35 },
          });
        });
      };
      spinOnScroll('.hero-symbol', '.hero');
      setupSectionSymbols(gsap);
      const cleanupWordReveal = setupWordReveal(gsap, ScrollTrigger);
      gsap.fromTo('.about h2', { y: 58, scale: .93 }, {
        y: 0,
        scale: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: '.about',
          start: 'top bottom',
          end: () => {
            const pinned = ScrollTrigger.getAll().find((trigger) => trigger.pin === document.querySelector('.about'));
            return pinned ? pinned.start - 40 : 'bottom top';
          },
          scrub: true,
          invalidateOnRefresh: true,
        },
      });
      gsap.utils.toArray('.contact h2').forEach((heading) => {
        gsap.fromTo(heading, { y: 45, scale: .96 }, {
          y: 0,
          scale: 1,
          ease: 'none',
          scrollTrigger: { trigger: heading, start: 'top 95%', end: 'top 50%', scrub: .25 },
        });
      });
      const cleanupSelectedWork = setupSelectedWork(gsap);
      setupContactReveal(gsap);

      const horizontalWork = gsap.matchMedia();
      horizontalWork.add('(min-width: 900px) and (hover: hover) and (pointer: fine)', () => {
        const work = document.querySelector('.work');
        const viewport = work?.querySelector('.projects-grid');
        const track = work?.querySelector('.projects-track');
        if (!work || !viewport || !track) return;

        work.classList.add('is-horizontal');
        ScrollTrigger.refresh();

        const panels = () => Array.from(track.children);
        const distance = () => {
          const items = panels();
          if (items.length < 2) return 0;
          const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
          return Math.max(0, Math.round((items[0].offsetWidth + gap) * (items.length - 1)));
        };

        const slide = gsap.timeline({
          scrollTrigger: {
            trigger: viewport,
            start: 'top top',
            end: () => `+=${Math.round(distance() * 1.15)}`,
            pin: true,
            pinSpacing: true,
            anticipatePin: 1,
            scrub: .7,
            invalidateOnRefresh: true,
          },
        });

        slide.to(track, { x: () => -distance(), ease: 'power1.inOut' }, 0);

        const revealFocused = (event) => {
          const project = event.target instanceof Element ? event.target.closest('.project') : null;
          const trigger = slide.scrollTrigger;
          if (!project || !trigger) return;
          const items = panels();
          const progress = items.length > 1 ? items.indexOf(project) / (items.length - 1) : 0;
          window.scrollTo(0, trigger.start + (trigger.end - trigger.start) * progress);
        };
        track.addEventListener('focusin', revealFocused);

        return () => {
          track.removeEventListener('focusin', revealFocused);
          slide.scrollTrigger?.kill();
          slide.kill();
          work.classList.remove('is-horizontal');
          gsap.set(track, { clearProps: 'transform' });
          ScrollTrigger.refresh();
        };
      });

      return () => {
        cleanupWordReveal();
        cleanupSelectedWork();
        horizontalWork.revert();
      };
    });

    media.add('(prefers-reduced-motion: reduce)', () => {
      const fadeIn = (element, trigger, delay = 0) => {
        gsap.fromTo(element, { opacity: 0 }, {
          opacity: 1,
          duration: .25,
          delay,
          ease: 'power1.out',
          clearProps: 'opacity',
          ...(trigger ? { scrollTrigger: { trigger, start: 'top 88%', toggleActions: 'play none none none' } } : {}),
        });
      };

      gsap.set(['.hero h1 span', '.wordmark', '.hero-symbol', '.section-symbol', '.hero-foot', '.work h2', '.about h2', '.contact h2', '.project', '.project-caption h3', '.project-caption p', '.contact-form'], {
        clearProps: 'all',
      });

      if (!entrancePlayed) {
        entrancePlayed = true;
        fadeIn('.hero h1 span', null, 0);
        fadeIn('.wordmark', null, 0);
        fadeIn('.hero-symbol', null, .05);
        fadeIn('.hero-foot', null, .1);
      }
      gsap.utils.toArray('.section-symbol').forEach((symbol) => fadeIn(symbol, symbol.closest('.section-heading') || symbol.parentElement));
      gsap.utils.toArray('.about h2, .work h2, .contact h2').forEach((heading) => fadeIn(heading, heading));
      gsap.utils.toArray('.project, .project-caption h3, .project-caption p, .contact-form').forEach((element) => fadeIn(element, element));
    });
    if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh());
    window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
  }

  const cursor = document.querySelector('.cursor');
  if (!cursor) return;
  let disposeCursor = () => {};

  const configureCursor = () => {
    disposeCursor();
    root.classList.remove('custom-cursor');
    cursor.classList.add('is-hidden');
    cursor.classList.remove('is-hovering', 'is-typing');
    if (!finePointer.matches || forcedColors.matches) return;

    let frame = 0;
    let initialized = false;
    let currentX = 0;
    let currentY = 0;
    let targetX = 0;
    let targetY = 0;
    let previousTime = 0;
    let hovering = false;
    let typing = false;
    let cursorAngle = 0;
    cursor.style.setProperty('--cursor-angle', '0deg');

    const render = (time) => {
      const elapsed = previousTime ? Math.min(time - previousTime, 64) : 16.67;
      previousTime = time;
      const smoothing = 1 - Math.exp(-elapsed / (reducedMotion.matches ? 8 : 45));
      currentX += (targetX - currentX) * smoothing;
      currentY += (targetY - currentY) * smoothing;
      cursor.style.transform = `translate3d(${currentX - 8}px, ${currentY - 8}px, 0)`;
      if (Math.abs(targetX - currentX) + Math.abs(targetY - currentY) > .1) {
        frame = window.requestAnimationFrame(render);
      } else {
        frame = 0;
        previousTime = 0;
      }
    };

    const move = (event) => {
      if (event.pointerType !== 'mouse') return;
      targetX = event.clientX;
      targetY = event.clientY;
      if (!initialized) {
        currentX = targetX;
        currentY = targetY;
        initialized = true;
      }
      root.classList.add('custom-cursor');
      cursor.classList.remove('is-hidden');
      if (!frame) frame = window.requestAnimationFrame(render);
    };

    const hover = (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const nextTyping = Boolean(target && target.closest('input, textarea, select, [contenteditable="true"]'));
      const nextHover = !nextTyping && Boolean(target && target.closest('a, button, .project-preview'));
      if (nextTyping === typing && nextHover === hovering) return;
      typing = nextTyping;
      hovering = nextHover;
      cursorAngle += 180;
      cursor.style.setProperty('--cursor-angle', `${cursorAngle}deg`);
      cursor.classList.toggle('is-typing', typing);
      cursor.classList.toggle('is-hovering', hovering);
    };

    const hide = () => {
      hovering = false;
      typing = false;
      cursor.classList.remove('is-hovering', 'is-typing');
      cursor.classList.add('is-hidden');
      root.classList.remove('custom-cursor');
      window.cancelAnimationFrame(frame);
      frame = 0;
      previousTime = 0;
      initialized = false;
    };

    const tap = (event) => {
      if (event.pointerType !== 'mouse') hide();
    };
    const keyboard = (event) => {
      if (event.key === 'Tab') hide();
    };
    const visibility = () => {
      if (document.hidden) hide();
    };

    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', tap, { passive: true });
    document.addEventListener('pointerover', hover, { passive: true });
    document.documentElement.addEventListener('pointerleave', hide);
    window.addEventListener('blur', hide);
    window.addEventListener('keydown', keyboard);
    document.addEventListener('visibilitychange', visibility);

    disposeCursor = () => {
      hide();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', tap);
      document.removeEventListener('pointerover', hover);
      document.documentElement.removeEventListener('pointerleave', hide);
      window.removeEventListener('blur', hide);
      window.removeEventListener('keydown', keyboard);
      document.removeEventListener('visibilitychange', visibility);
    };
  };

  configureCursor();
  finePointer.addEventListener('change', configureCursor);
  reducedMotion.addEventListener('change', configureCursor);
  forcedColors.addEventListener('change', configureCursor);
})();
