import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const apiKey = '8692ba16-ebb4-4f5a-a96d-e19ca0d94ee4';

    // Construct the specific Balance API Endpoint
    const url = new URL('https://clientlogin.bulksmsgh.com/api/smsapibalance');
    url.searchParams.append('key', apiKey);

    // Fetch the balance
    const response = await fetch(url.toString(), {
      method: 'GET',
    });

    const responseText = await response.text();

    if (!response.ok) {
      throw new Error(`Failed to fetch SMS balance: ${responseText}`);
    }

    return new Response(
      JSON.stringify({ success: true, balance_response: responseText }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    )

  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    )
  }
})
