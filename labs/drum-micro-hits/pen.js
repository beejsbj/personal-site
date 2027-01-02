document.querySelectorAll("span").forEach(el => {
  el.addEventListener("click", () => {
    el.classList.add("active");
    setTimeout(() => el.classList.remove("active"), 800);
  });
});
