const $pageLoader = document.querySelector(".page-loader");
$pageLoader.innerHTML = `
    <div class="red"></div>
    <div class="orange"></div>
    <div class="yellow"></div>
    <div class="green"></div>
    <div class="cyan"></div>
    <div class="blue"></div>
    <div class="purple"></div>
    <div class="red"></div>
    <div class="orange"></div>
    <div class="yellow"></div>
    <div class="green"></div>
    <div class="cyan"></div>
    <div class="blue"></div>
    <div class="purple"></div>
`;

const $button = document.querySelector(".go");
const $page = document.querySelector(".fake-page");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Demo: swap the fake page's content while the stripes cover it
const titles = ["Rainbow stripe wipe", "Same stripes, other way out"];
function swapPage() {
  const next = $page.dataset.page === "1" ? "2" : "1";
  $page.dataset.page = next;
  $page.querySelector(".page-no").textContent = next;
  $page.querySelector(".page-title").textContent = titles[next - 1];
}

// Original leaveAnimation + enterAnimation from pageTransition.js (16159f2)
function leaveAnimation() {
  const leaveTimeline = gsap.timeline();
  return leaveTimeline
    .set(".page-loader", {
      width: "100vw",
    })
    .set(".page-loader div", {
      x: "100%",
    })
    .to(".page-loader div", {
      x: "0%",
      duration: 0.5,

      stagger: {
        from: "end",
        each: 0.05,
        ease: "circ.out",
      },
      onComplete: swapPage,
    });
}

function enterAnimation() {
  const enterTimeline = gsap.timeline();
  return enterTimeline
    .to(".page-loader div", {
      x: "-100%",
      duration: 0.5,
      stagger: {
        from: "end",
        each: 0.05,
      },
    })
    .to(".page-loader", {
      width: "0",
      duration: 0.01,
    });
}

$button.addEventListener("click", () => {
  if ($button.disabled) return;
  if (reduceMotion.matches) {
    // Reduced motion: no sweep, just the page change
    swapPage();
    return;
  }
  $button.disabled = true;
  gsap
    .timeline({ onComplete: () => ($button.disabled = false) })
    .add(leaveAnimation())
    .add(enterAnimation());
});
