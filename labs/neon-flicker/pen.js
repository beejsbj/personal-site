// From TitleSign.jsx (be62143): pick two of the eight letters at random and give each its own loop.
const sign = document.querySelector("h1");
const wall = document.querySelector(".wall");

function powerOn() {
  sign.querySelectorAll("span").forEach((letter) => {
    letter.classList.remove("flicker-animation", "flicker-animation2");
  });

  var titleLetter = document.querySelector(
    `h1 span:nth-of-type(${Math.floor(Math.random() * 8) + 1})`
  );
  titleLetter.classList.add("flicker-animation");

  var titleLetter2 = document.querySelector(
    `h1 span:nth-of-type(${Math.floor(Math.random() * 8) + 1})`
  );
  titleLetter2.classList.add("flicker-animation2");
}

powerOn();

// Demo only: restart the power-on by replaying every animation from the top.
// (.flicker-in-2 is !important, so the sign restarts by dropping and re-adding the class.)
document.querySelector(".replay").addEventListener("click", () => {
  const els = [wall, ...sign.querySelectorAll("span")];
  sign.classList.remove("flicker-in-2");
  for (const el of els) el.style.animation = "none";
  void wall.offsetWidth;
  sign.classList.add("flicker-in-2");
  for (const el of els) el.style.animation = "";
  powerOn();
});
