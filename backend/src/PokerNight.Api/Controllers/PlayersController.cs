using Microsoft.AspNetCore.Mvc;
using PokerNight.Api.Contracts;
using PokerNight.Api.Services;

namespace PokerNight.Api.Controllers;

[ApiController]
[Route("api/groups/{groupId:guid}/players")]
public class PlayersController(PlayerService service) : ControllerBase
{
    [HttpPost]
    public async Task<ActionResult<PlayerResponse>> CreatePlayer(Guid groupId, CreatePlayerRequest request)
    {
        var player = await service.CreatePlayerAsync(groupId, request);
        return CreatedAtAction(nameof(GetPlayers), new { groupId }, player);
    }

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<PlayerResponse>>> GetPlayers(Guid groupId)
        => Ok(await service.GetPlayersAsync(groupId));
}
