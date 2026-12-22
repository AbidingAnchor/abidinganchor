import { useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';

import { companionDailyLimit, NEW_DAILY_LIMITS as DAILY_LIMITS } from '../utils/membership';

export function useAiUsage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const getTodayDate = () => new Date().toISOString().split('T')[0];

  const resolveTier = ({ supporterTier, isSupporter } = {}) => {
    if (supporterTier && DAILY_LIMITS[supporterTier] !== undefined) return supporterTier;
    if (isSupporter) return 'monthly';
    return 'free';
  };

  const getUsage = useCallback(async ({ supporterTier, isSupporter, companionDailyLimit: storedLimit, legacyCosmetics } = {}) => {
    setError(null);
    const tier = resolveTier({ supporterTier, isSupporter });
    const limit = companionDailyLimit({
      supporter_tier: tier,
      companion_daily_limit: storedLimit,
      legacy_cosmetics: legacyCosmetics,
    });

    if (limit === Infinity) {
      return { count: 0, remaining: Infinity };
    }

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setError('User not authenticated');
      return { count: 0, remaining: limit };
    }

    const today = getTodayDate();
    const { data, error: fetchError } = await supabase
      .from('ai_usage')
      .select('count')
      .eq('user_id', user.id)
      .eq('usage_date', today)
      .maybeSingle();

    if (fetchError) {
      setError(fetchError.message);
      return { count: 0, remaining: limit };
    }

    const count = data?.count ?? 0;
    return { count, remaining: Math.max(0, limit - count) };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkAndIncrement = useCallback(async ({ supporterTier, isSupporter = false, companionDailyLimit: storedLimit, legacyCosmetics } = {}) => {
    setLoading(true);
    setError(null);

    try {
      const tier = resolveTier({ supporterTier, isSupporter });
      const limit = companionDailyLimit({
        supporter_tier: tier,
        companion_daily_limit: storedLimit,
        legacy_cosmetics: legacyCosmetics,
      });

      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        setError('User not authenticated');
        return { allowed: false, remaining: 0, count: 0 };
      }

      if (limit === Infinity) {
        return { allowed: true, remaining: Infinity, count: 0 };
      }

      const usage = await getUsage({ supporterTier, isSupporter, companionDailyLimit: storedLimit, legacyCosmetics });
      return {
        allowed: false,
        remaining: usage.remaining,
        count: usage.count,
        reason: 'The study limit is enforced by the server.',
      };
    } catch (err) {
      setError(err.message);
      return { allowed: false, remaining: 0, count: 0 };
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { checkAndIncrement, getUsage, loading, error };
}
