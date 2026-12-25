// A stand-in for lottie.min.js with the few calls the page and the check make.
(function () {
  function loadAnimation (options) {
    var listeners = {}
    var request = new XMLHttpRequest()
    var from = 0
    var startedAt = null
    var svg = null
    var anim = {
      isLoaded: false,
      currentFrame: 0,
      totalFrames: 0,
      frameRate: 0,
      addEventListener: function (name, f) { (listeners[name] = listeners[name] || []).push(f) },
      play: function () { if (startedAt === null) { startedAt = performance.now(); requestAnimationFrame(step) } },
      goToAndPlay: function (value, isFrame) { seek(value, isFrame); startedAt = null; anim.play() },
      goToAndStop: function (value, isFrame) { seek(value, isFrame); startedAt = null },
      destroy: function () { listeners = {}; startedAt = null; request.abort(); if (svg) svg.remove() }
    }
    function seek (value, isFrame) {
      from = anim.currentFrame = Math.min(isFrame ? value : value * anim.frameRate / 1000, anim.totalFrames - 1)
    }
    function step () {
      if (startedAt === null) return
      var frame = from + (performance.now() - startedAt) * anim.frameRate / 1000
      anim.currentFrame = Math.min(frame, anim.totalFrames - 1)
      if (frame < anim.totalFrames - 1) requestAnimationFrame(step)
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
