// Hero slideshow: crossfade between the .slide figures in index.html.
// A slide with data-until="YYYY-MM-DD" is dropped after that date (South Africa time).
export function initHeroSlides() {
  const wrap = document.getElementById("slides");
  if (!wrap) return;

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg" }).format(new Date());
  const all = [...wrap.querySelectorAll(".slide")];
  const slides = all.filter((s) => !s.dataset.until || today <= s.dataset.until);
  all.filter((s) => !slides.includes(s)).forEach((s) => s.remove());
  if (!slides.length) return;

  const dots = document.getElementById("heroDots");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let cur = 0,
    timer = null;

  dots.innerHTML = slides
    .map((_, i) => `<button type="button" aria-label="Slide ${i + 1} of ${slides.length}" data-i="${i}"></button>`)
    .join("");
  dots.hidden = slides.length < 2;

  function show(i) {
    const old = slides[cur];
    cur = i;
    if (old !== slides[i]) {
      old.classList.remove("on");
      old.classList.add("prev"); // stays visible underneath until the new slide has faded in
      setTimeout(() => old.classList.remove("prev"), 1300);
    }
    slides[i].classList.remove("prev");
    slides[i].classList.add("on");
    [...dots.children].forEach((d, j) => d.setAttribute("aria-current", j === i));
  }
  const next = () => show((cur + 1) % slides.length);
  const stop = () => clearInterval(timer);
  const play = () => {
    stop();
    if (!still && slides.length > 1 && !document.hidden) timer = setInterval(next, 5500);
  };

  dots.onclick = (e) => {
    if (e.target.dataset.i === undefined) return;
    show(+e.target.dataset.i);
    play();
  };
  wrap.addEventListener("mouseenter", stop);
  wrap.addEventListener("mouseleave", play);
  document.addEventListener("visibilitychange", play);

  show(0);
  play();
}
