document.getElementById("light").addEventListener("change", (e) => {
  document.documentElement.classList.toggle("light", e.target.checked);
});
