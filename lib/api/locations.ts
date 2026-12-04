import { apiRequest } from './client';

export type LocationAreaType = 'town' | 'area';

export type ManagedLocation = {
  id: string;
  name: string;
  enabled: boolean;
  deleted?: boolean;
  type?: LocationAreaType;
  latitude?: number;
  longitude?: number;
  zones?: ManagedLocation[];
  areas?: ManagedLocation[];
};

export function getLocationAreas(city?: ManagedLocation): ManagedLocation[] {
  const locations = city?.areas?.length
    ? city.areas
    : city?.zones
        ?.filter((zone) => zone.enabled !== false || zone.deleted)
        .flatMap((zone) => zone.areas ?? []) ?? [];
  const seen = new Set<string>();

  return locations.filter((area) => {
    const normalizedName = area.name.trim().toLowerCase();
    if ((area.enabled === false && !area.deleted) || !normalizedName || seen.has(normalizedName)) {
      return false;
    }
    seen.add(normalizedName);
    return true;
  }).sort((first, second) => first.name.localeCompare(second.name));
}

type LocationResponse = { success: boolean; data: { cities: ManagedLocation[] } };

function withoutTestLocationEntries(response: LocationResponse): LocationResponse {
  return {
    ...response,
    data: {
      ...response.data,
      cities: response.data.cities.map((city) => {
        const normalizedCityName = city.name.trim().toLowerCase();
        const filteredCity = { ...city };

        if (normalizedCityName === 'mangalagiri') {
          filteredCity.zones = city.zones?.filter((zone) => {
            const normalizedZoneName = zone.name
              .trim()
              .toLowerCase()
              .replace(/[\s_-]+/g, '');
            return normalizedZoneName !== 'test' && normalizedZoneName !== 'testzone';
          });
        }

        if (normalizedCityName === 'warangal') {
          const isTestTown = (location: ManagedLocation) =>
            location.type === 'town' && location.name.trim().toLowerCase() === 'test';

          filteredCity.areas = city.areas?.filter((area) => !isTestTown(area));
          filteredCity.zones = city.zones?.map((zone) => ({
            ...zone,
            areas: zone.areas?.filter((area) => !isTestTown(area)),
          }));
        }

        return filteredCity;
      }).sort((first, second) =>
        first.name.trim().localeCompare(second.name.trim(), undefined, {
          sensitivity: 'base',
        }),
      ),
    },
  };
}

export async function getLocationCatalog(): Promise<LocationResponse> {
  const response = await apiRequest<LocationResponse>('/api/v1/locations');
  return withoutTestLocationEntries(response);
}

export async function getActiveLocationCatalog(): Promise<LocationResponse> {
  const response = await apiRequest<LocationResponse>('/api/v1/locations/active');
  return withoutTestLocationEntries(response);
}

async function mutateLocation(endpoint: string, method: 'POST' | 'PATCH' | 'DELETE', body?: object) {
  return apiRequest<LocationResponse>(endpoint, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

export const createLocationCity = (name: string) =>
  mutateLocation('/api/v1/locations/cities', 'POST', { name });

export const updateLocationCity = (cityId: string, updates: { name?: string; enabled?: boolean }) =>
  mutateLocation(`/api/v1/locations/cities/${encodeURIComponent(cityId)}`, 'PATCH', updates);

export const deleteLocationCity = (cityId: string) =>
  mutateLocation(`/api/v1/locations/cities/${encodeURIComponent(cityId)}`, 'DELETE');

export const createLocationZone = (cityId: string, name: string) =>
  mutateLocation(`/api/v1/locations/cities/${encodeURIComponent(cityId)}/zones`, 'POST', { name });

export const updateLocationZone = (
  cityId: string,
  zoneId: string,
  updates: { name?: string; enabled?: boolean },
) =>
  mutateLocation(`/api/v1/locations/cities/${encodeURIComponent(cityId)}/zones/${encodeURIComponent(zoneId)}`, 'PATCH', updates);

export const deleteLocationZone = (cityId: string, zoneId: string) =>
  mutateLocation(`/api/v1/locations/cities/${encodeURIComponent(cityId)}/zones/${encodeURIComponent(zoneId)}`, 'DELETE');

export const createCityLocationArea = (cityId: string, name: string, type: LocationAreaType) =>
  mutateLocation(`/api/v1/locations/cities/${encodeURIComponent(cityId)}/areas`, 'POST', { name, type });

export const updateCityLocationArea = (
  cityId: string,
  areaId: string,
  updates: { name?: string; enabled?: boolean; type?: LocationAreaType },
) =>
  mutateLocation(
    `/api/v1/locations/cities/${encodeURIComponent(cityId)}/areas/${encodeURIComponent(areaId)}`,
    'PATCH',
    updates,
  );

export const deleteCityLocationArea = (cityId: string, areaId: string) =>
  mutateLocation(`/api/v1/locations/cities/${encodeURIComponent(cityId)}/areas/${encodeURIComponent(areaId)}`, 'DELETE');

export const createLocationArea = (cityId: string, zoneId: string, name: string, type: LocationAreaType) =>
  mutateLocation(
    `/api/v1/locations/cities/${encodeURIComponent(cityId)}/zones/${encodeURIComponent(zoneId)}/areas`,
    'POST',
    { name, type },
  );

export const updateLocationArea = (
  cityId: string,
  zoneId: string,
  areaId: string,
  updates: { name?: string; enabled?: boolean; type?: LocationAreaType },
) =>
  mutateLocation(
    `/api/v1/locations/cities/${encodeURIComponent(cityId)}/zones/${encodeURIComponent(zoneId)}/areas/${encodeURIComponent(areaId)}`,
    'PATCH',
    updates,
  );

export const deleteLocationArea = (cityId: string, zoneId: string, areaId: string) =>
  mutateLocation(
    `/api/v1/locations/cities/${encodeURIComponent(cityId)}/zones/${encodeURIComponent(zoneId)}/areas/${encodeURIComponent(areaId)}`,
    'DELETE',
  );