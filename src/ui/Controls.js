export class Controls {
  constructor(vehicle) {
    this.vehicle = vehicle;
    this.onKeyDown = (event) => {
      const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
      if (keys.includes(event.code)) event.preventDefault();
      if (event.code === 'KeyR') this.vehicle.reset();
      this.vehicle.setControl(event.code, true);
    };
    this.onKeyUp = (event) => this.vehicle.setControl(event.code, false);
    this.onBlur = () => {
      ['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].forEach((key) => this.vehicle.setControl(key, false));
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    document.querySelectorAll('[data-control]').forEach((button) => {
      const control = button.dataset.control;
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        this.vehicle.setControl(control, true);
      });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((name) => {
        button.addEventListener(name, () => this.vehicle.setControl(control, false));
      });
    });
  }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}
