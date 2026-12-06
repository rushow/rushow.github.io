// Header background and progress bar on scroll, mobile menu, active nav link,
// photo viewer, footer year.
(function () {
  var header = document.getElementById('site-header');
  var toggle = header.querySelector('.menu-toggle');
  var links = header.querySelectorAll('.site-nav a');
  var progress = document.getElementById('scroll-progress');

  function onScroll() {
    header.classList.toggle('is-solid', window.scrollY > 40);
    if (progress) {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.transform = 'scaleX(' + (max > 0 ? Math.min(window.scrollY / max, 1) : 0) + ')';
    }
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);

  function closeMenu() {
    header.classList.remove('menu-open');
    toggle.setAttribute('aria-expanded', 'false');
  }
  toggle.addEventListener('click', function () {
    var open = header.classList.toggle('menu-open');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  links.forEach(function (a) { a.addEventListener('click', closeMenu); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  if ('IntersectionObserver' in window) {
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting && byId[entry.target.id]) {
          links.forEach(function (a) { a.classList.remove('is-active'); });
          byId[entry.target.id].classList.add('is-active');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(byId).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) observer.observe(el);
    });
  }

  // Photos rise into place, a few at a time, as the grid scrolls into view.
  var tiles = document.querySelectorAll('.photo-grid li');
  if ('IntersectionObserver' in window) {
    var reveal = new IntersectionObserver(function (entries) {
      var batch = 0;
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.style.setProperty('--i', batch++);
          entry.target.classList.add('is-in');
          reveal.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    tiles.forEach(function (li) { reveal.observe(li); });
  } else {
    tiles.forEach(function (li) { li.classList.add('is-in'); });
  }

  // Photo viewer. Without JavaScript, each photo simply links to its Pexels page.
  var box = document.getElementById('lightbox');
  var photos = Array.prototype.slice.call(document.querySelectorAll('.photo-grid .ph'));
  if (box && photos.length && typeof box.showModal === 'function') {
    var img = box.querySelector('img');
    var text = box.querySelector('.lb-text');
    var link = box.querySelector('.lb-link');
    var current = 0;

    function show(i) {
      current = (i + photos.length) % photos.length;
      var a = photos[current];
      var thumb = a.querySelector('img');
      img.classList.add('is-loading');
      img.onload = function () { img.classList.remove('is-loading'); };
      img.src = a.getAttribute('data-full');
      img.alt = thumb.alt;
      var place = a.querySelector('.ph-place');
      text.textContent = a.querySelector('.ph-title').textContent + (place ? ', ' + place.textContent : '');
      link.href = a.href;
    }
    photos.forEach(function (a, i) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        show(i);
        box.showModal();
      });
    });
    box.querySelector('.lb-close').addEventListener('click', function () { box.close(); });
    box.querySelector('.lb-prev').addEventListener('click', function () { show(current - 1); });
    box.querySelector('.lb-next').addEventListener('click', function () { show(current + 1); });
    box.addEventListener('click', function (e) { if (e.target === box) box.close(); });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') show(current - 1);
      if (e.key === 'ArrowRight') show(current + 1);
    });
    box.addEventListener('close', function () { img.removeAttribute('src'); photos[current].focus(); });
  }

  // 3D tilt: cards and photos lean toward the pointer, with a soft light reflection.
  // Only for mouse or trackpad users who haven't asked for reduced motion.
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('.card:not(.face), .lang-card, .photo-grid .ph').forEach(function (el) {
      el.classList.add('tilt');
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        el.classList.add('is-tilting');
        el.style.transform = 'perspective(900px) rotateX(' + ((0.5 - py) * 10).toFixed(2) + 'deg) rotateY(' + ((px - 0.5) * 12).toFixed(2) + 'deg)';
        el.style.setProperty('--gx', (px * 100) + '%');
        el.style.setProperty('--gy', (py * 100) + '%');
      });
      el.addEventListener('pointerleave', function () { el.classList.remove('is-tilting'); el.style.transform = ''; });
    });
  }

  var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Flip cards: tap to flip on touch screens (hover and keyboard focus flip them in CSS)
  document.querySelectorAll('.flip-card').forEach(function (card) {
    card.addEventListener('click', function (e) { if (!e.target.closest('a')) card.classList.toggle('flipped'); });
    card.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); card.classList.toggle('flipped'); } });
  });

  // Odometer: the numbers in the band roll into place when they scroll into view
  var stats = document.querySelectorAll('.stat-num');
  if (stats.length && !reduceMotion && 'IntersectionObserver' in window) {
    var strips = [];
    stats.forEach(function (el) {
      var value = el.textContent.trim();
      el.textContent = '';
      var sr = document.createElement('span'); sr.className = 'visually-hidden'; sr.textContent = value; el.appendChild(sr);
      value.split('').forEach(function (ch) {
        var col = document.createElement('span'); col.className = 'odo-col'; col.setAttribute('aria-hidden', 'true');
        if (/[0-9]/.test(ch)) {
          var strip = document.createElement('span'); strip.className = 'odo-strip';
          for (var r = 0; r < 3; r++) for (var d = 0; d < 10; d++) { var s = document.createElement('span'); s.textContent = d; strip.appendChild(s); }
          strip.dataset.target = 20 + Number(ch); col.appendChild(strip); strips.push(strip);
        } else { col.textContent = ch; }
        el.appendChild(col);
      });
    });
    var rolled = false;
    new IntersectionObserver(function (entries, obs) {
      if (rolled || !entries[0].isIntersecting) return;
      rolled = true; obs.disconnect();
      strips.forEach(function (s, i) {
        s.style.transition = 'transform ' + (1.6 + i * 0.18) + 's cubic-bezier(.2,.7,.2,1)';
        s.style.transform = 'translateY(-' + s.dataset.target + 'em)';
      });
    }, { threshold: 0.5 }).observe(stats[0].closest('section') || stats[0]);
  }

  // Constellation footer: join the stars with lines; light the lines of the star you point at
  var sky = document.querySelector('.constellation');
  if (sky) {
    var svg = sky.querySelector('.c-lines'), items = [].slice.call(sky.querySelectorAll('li'));
    var pairs = [[0, 1], [1, 2], [2, 3], [3, 5], [2, 4], [4, 6], [5, 6]];
    var pos = items.map(function (li) { return [li.style.getPropertyValue('--x').trim(), li.style.getPropertyValue('--y').trim()]; });
    svg.innerHTML = pairs.map(function (p) {
      return '<line data-a="' + p[0] + '" data-b="' + p[1] + '" x1="' + pos[p[0]][0] + '" y1="' + pos[p[0]][1] + '" x2="' + pos[p[1]][0] + '" y2="' + pos[p[1]][1] + '"/>';
    }).join('');
    items.forEach(function (li, i) {
      var a = li.querySelector('a');
      function light(on) { svg.querySelectorAll('line').forEach(function (l) { if (+l.dataset.a === i || +l.dataset.b === i) l.classList.toggle('is-lit', on); }); }
      a.addEventListener('pointerenter', function () { light(true); }); a.addEventListener('pointerleave', function () { light(false); });
      a.addEventListener('focus', function () { light(true); }); a.addEventListener('blur', function () { light(false); });
    });
    for (var t = 0; t < 60; t++) {
      var tw = document.createElement('span'); tw.className = 'c-twinkle'; tw.setAttribute('aria-hidden', 'true');
      tw.style.left = (Math.random() * 100) + '%'; tw.style.top = (Math.random() * 100) + '%';
      tw.style.opacity = (0.25 + Math.random() * 0.6).toFixed(2); tw.style.animationDelay = (Math.random() * 3).toFixed(2) + 's';
      sky.insertBefore(tw, svg);
    }
  }

  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
})();
