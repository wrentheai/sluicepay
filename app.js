// Sluice -- Landing page JS

(function () {
  'use strict';

  // Waitlist form handler
  var form = document.getElementById('waitlist-form');
  var msg = document.getElementById('waitlist-msg');

  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = form.querySelector('input[name="email"]').value.trim();
      if (!email) return;

      // For now, open mailto as a simple fallback
      // TODO: Replace with Cloudflare Worker endpoint
      var btn = form.querySelector('button');
      var originalText = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Submitting...';

      // Simulate submission (replace with actual endpoint)
      // POST to /api/waitlist when the worker is ready
      setTimeout(function () {
        msg.className = 'waitlist-msg success';
        msg.textContent = "You're on the list. We'll be in touch.";
        btn.textContent = 'Joined!';
        btn.disabled = true;
        form.querySelector('input[name="email"]').disabled = true;

        // Store email in localStorage as backup
        try {
          var emails = JSON.parse(localStorage.getItem('sluice_waitlist') || '[]');
          emails.push({ email: email, ts: Date.now() });
          localStorage.setItem('sluice_waitlist', JSON.stringify(emails));
        } catch (err) {
          // silent fail
        }
      }, 800);
    });
  }

  // Smooth reveal on scroll
  var observer = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
        }
      });
    },
    { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
  );

  document.querySelectorAll(
    '.problem-card, .sf-item, .step, .feature-card, .waitlist-box'
  ).forEach(function (el) {
    el.classList.add('reveal');
    observer.observe(el);
  });

  // Add reveal CSS dynamically
  var style = document.createElement('style');
  style.textContent =
    '.reveal { opacity: 0; transform: translateY(20px); transition: opacity 0.5s ease, transform 0.5s ease; }' +
    '.reveal.visible { opacity: 1; transform: translateY(0); }' +
    '.reveal:nth-child(2) { transition-delay: 0.1s; }' +
    '.reveal:nth-child(3) { transition-delay: 0.2s; }';
  document.head.appendChild(style);
})();
