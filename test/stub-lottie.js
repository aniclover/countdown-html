// A stand-in for lottie.min.js with the few calls the page and the check make.
(function () {
  function loadAnimation (options) {
    var listeners = {}
    var request = new XMLHttpRequest()
    var svg = null
    var anim = {
      isLoaded: false,
      currentFrame: 0,
      totalFrames: 0,
      frameRate: 0,
      addEventListener: function (name, f) { (listeners[name] = listeners[name] || []).push(f) },
      goToAndStop: function (value, isFrame) {
        anim.currentFrame = Math.min(isFrame ? value : value * anim.frameRate / 1000, anim.totalFrames - 1)
      },
      destroy: function () { listeners = {}; request.abort(); if (svg) svg.remove() }
    }
    function emit (name) { (listeners[name] || []).forEach(function (f) { f() }) }
    request.onload = function () {
      var data = null
      try { if (request.status === 200) data = JSON.parse(request.responseText) } catch (e) {}
      if (!data) return emit('data_failed')
      anim.frameRate = data.fr
      anim.totalFrames = data.op - data.ip
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      options.container.appendChild(svg)
      anim.isLoaded = true
      emit('DOMLoaded')
    }
    request.onerror = function () { emit('data_failed') }
    request.open('GET', options.path)
    request.send()
    return anim
  }
  window.lottie = window.bodymovin = { loadAnimation: loadAnimation }
})()
