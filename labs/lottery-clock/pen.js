// As in the original: count down to seven days from now.
var d = new Date();
d.setUTCDate(d.getUTCDate() + 7);
new FlipDown(d.getTime() / 1000, "flipdown-row").start();
new FlipDown(d.getTime() / 1000, "flipdown-scatter").start();
