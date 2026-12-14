// Menú móvil: desplaza la barra para que se vea el apartado actual
(function () {
  var bar = document.querySelector('nav .wrap'), a = document.querySelector('nav a.on');
  if (bar && a) bar.scrollLeft = a.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2;
})();
