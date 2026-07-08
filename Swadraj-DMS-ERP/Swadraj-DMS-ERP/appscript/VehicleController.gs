class VehicleController {
  static list(options = {}) { return VehicleService.list(options); }
  static save(data) { return isBlank(data['VEHICLE_ID']) ? VehicleService.create(data) : VehicleService.update(data); }
  static delete(id) { return VehicleService.delete(id); }
  static get(id) { return VehicleService.get(id); }
  static currentLoad(vehicleNo) { return VehicleService.currentLoad(vehicleNo); }
}
