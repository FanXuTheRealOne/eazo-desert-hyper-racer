export const VEHICLE_VARIANTS = ['hyper', 'endurance50', 'toyota8'];

export const VEHICLE_LABELS = {
  hyper: 'Y2K',
  endurance50: '50',
  toyota8: 'T8',
};

export function resolveVehicleVariant(searchParams) {
  const requested = searchParams.get('vehicle');
  return VEHICLE_VARIANTS.includes(requested) ? requested : 'hyper';
}
