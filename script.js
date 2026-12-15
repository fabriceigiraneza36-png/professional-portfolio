(() => {
  const loader = document.getElementById('loader');
  const ldNum = document.getElementById('ld-num');
  const ldF = document.getElementById('ld-f');
  const hero = document.getElementById('hero');
  const about = document.getElementById('about');
  const clock = document.getElementById('clock');
  const greet = document.getElementById('greet');
  const btnLearn = document.getElementById('btn-learn');
  const btnBack = document.getElementById('btn-back');

  // Loader
  let progress = 0;
  const duration = 1600;
  const start = performance.now();

  function tick(now) {
    const t = Math.min(1, (now - start) / duration);
    progress = Math.round(t * 100);
    ldNum.textContent = progress;
    ldF.style.width = progress + '%';
    if (t < 1) {
      requestAnimationFrame(tick);
    } else {
      setTimeout(() => {
        loader.classList.add('done');
      }, 200);
    }
  }
  requestAnimationFrame(tick);

  // Clock + greeting
  function updateTime() {
    const now = new Date();
    const h = now.getHours();
    const m = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');
    const period = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    clock.textContent = `${h12}:${m}:${s} ${period}`;

    let g = 'Good Day';
    if (h < 12) g = 'Good Morning';
    else if (h < 17) g = 'Good Afternoon';
    else if (h < 21) g = 'Good Evening';
    else g = 'Good Night';
    greet.textContent = g + ',';
  }
  updateTime();
  setInterval(updateTime, 1000);

  // View switching
  function showAbout() {
    hero.classList.add('hidden');
    about.classList.remove('hidden');
  }
  function showHero() {
    about.classList.add('hidden');
    hero.classList.remove('hidden');
  }

  btnLearn.addEventListener('click', showAbout);
  btnBack.addEventListener('click', showHero);

  // Keyboard
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') showHero();
  });
})();
