// Traveling ball transition. Burooj Rashid, personal-site, April 2023.
// Ported from versions/v1:scripts/default/pageTransition.js (bbda917, 2d8ddf8).
// Barba is dropped: leaveAnimation and enterAnimation are as written, and a click handler
// runs them one after the other, swapping two panels in place of the fetched page.

gsap.registerPlugin(MotionPathPlugin);

const panels = [...document.querySelectorAll(".page")];
let current = panels[0];
let busy = false;

function leaveAnimation(data) {
  let bodyRect = document.body.getBoundingClientRect();
  let elemRect = data.trigger.getBoundingClientRect();
  //  get center of the element
  let triggerX = elemRect.left - bodyRect.left + elemRect.width / 2;
  let triggerY = elemRect.top - bodyRect.top + elemRect.height / 2;

  const leaveTimeline = gsap.timeline();
  return leaveTimeline
    .set(".page-loader", {
      y: triggerY,
      x: triggerX,
      height: "50px",
      width: "50px",
      opacity: 1,
    })
    .to(".page-loader", {
      motionPath: {
        path: [
          {
            x: triggerX,
            y: triggerY,
          },
          {
            x: window.innerWidth / 2,
            y: window.innerHeight / 2,
          },
        ],
        curviness: 3,
      },
      opacity: 1,
      duration: 0.5,
      ease: "elastic.out(0.2, 0.3)",
    })
    .to(".page-loader", {
      x: "-50vw",
      y: "-50vh",

      height: "200vh",
      width: "200vw",

      duration: 0.3,
      ease: "expo.in",
    })
    .to(".page-loader", {
      borderRadius: "0",
      duration: 0.01,
    })
    .to(".page-loader .booming-voice", {
      display: "block",
      color: "var(--paper)",
      onStart: function () {
        this.targets()[0].innerHTML = data.trigger.innerHTML;
        window.scrollTo({
          top: 0,
          left: 0,
        });
      },
    })
    .to(".page-loader", {
      backgroundColor: "var(--highlight)",
      ease: "expo.out",
    })
    .to(data.current.container, {
      duration: 0.01,
      display: "none",
    });
}

function enterAnimation(data) {
  let bodyRect = document.body.getBoundingClientRect();
  let elemRect = data.trigger.getBoundingClientRect();
  let triggerX = elemRect.left - bodyRect.left + elemRect.width / 2;
  let triggerY = elemRect.top - bodyRect.top + elemRect.height / 2;

  const enterTimeline = gsap.timeline();
  return enterTimeline
    .to(".page-loader .booming-voice", {
      display: "none",
      duration: 0.01,
      onComplete: function () {
        // Demo: show the next panel where the original swapped in the fetched page.
        data.current.container.hidden = true;
        data.next.container.hidden = false;
        data.next.container.style.display = "";
      },
    })
    .to(".page-loader", {
      x: triggerX,
      y: triggerY,
      height: "0",
      width: "0",
      borderRadius: "50%",
      duration: 0.3,
      ease: "expo.out",
      clearProps: "all",
    });
}

const reduced = matchMedia("(prefers-reduced-motion: reduce)");

document.querySelectorAll(".menu a").forEach((link) => {
  link.addEventListener("click", async (event) => {
    event.preventDefault();
    const next = panels.find((p) => p.dataset.page === link.hash.slice(1));
    if (busy || !next || next === current) return;
    busy = true;
    const data = { trigger: link, current: { container: current }, next: { container: next } };
    if (reduced.matches) {
      // Still frame: swap the panels with no ball.
      current.hidden = true;
      next.hidden = false;
    } else {
      // Barba runs leave, then enter.
      await leaveAnimation(data);
      await enterAnimation(data);
    }
    current = next;
    busy = false;
  });
});
