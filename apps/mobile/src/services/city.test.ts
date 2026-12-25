import { createCityLookup, type CitiesClient } from './city';

const CITY_ID = 'b1000000-0000-0000-0000-00000000000a';

function clientReturning(result: { data: unknown; error: unknown }): CitiesClient {
  return {
    from: (table) => ({
      select: (columns) => ({
        eq: (column, value) => ({
          maybeSingle: async () => {
            expect(table).toBe('cities');
            expect(columns).toBe('id');
            expect(column).toBe('code');
            expect(value).toBe('kafr-el-sheikh');
            return result;
          },
        }),
      }),
    }),
  };
}

describe('createCityLookup', () => {
  it('returns the id of the active city', async () => {
    const lookup = createCityLookup(clientReturning({ data: { id: CITY_ID }, error: null }));
    expect(await lookup.byCode('kafr-el-sheikh')).toBe(CITY_ID);
  });

  it('returns null when the city is not published', async () => {
    const lookup = createCityLookup(clientReturning({ data: null, error: null }));
    expect(await lookup.byCode('kafr-el-sheikh')).toBeNull();
  });

  it('rejects a payload that is not a city row', async () => {
    const lookup = createCityLookup(clientReturning({ data: { id: 'kafr' }, error: null }));
    expect(await lookup.byCode('kafr-el-sheikh')).toBeNull();
  });

  it('throws when the query fails so the screen can retry', async () => {
    const lookup = createCityLookup(
      clientReturning({ data: null, error: { message: 'Failed to fetch' } }),
    );
    await expect(lookup.byCode('kafr-el-sheikh')).rejects.toEqual({ message: 'Failed to fetch' });
  });
});
