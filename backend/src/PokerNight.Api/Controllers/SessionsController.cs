using Microsoft.AspNetCore.Mvc;
using PokerNight.Api.Contracts;
using PokerNight.Api.Services;

namespace PokerNight.Api.Controllers;

[ApiController]
[Route("api/sessions")]
public class SessionsController(SessionService service) : ControllerBase
{
    [HttpPost("~/api/groups/{groupId:guid}/sessions")]
    public async Task<ActionResult<SessionResponse>> StartSession(Guid groupId, StartSessionRequest request)
    {
        var session = await service.StartSessionAsync(groupId, request);
        return CreatedAtAction(nameof(GetSession), new { id = session.Id }, session);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<SessionResponse>> GetSession(Guid id)
        => Ok(await service.GetSessionAsync(id));

    [HttpPost("{id:guid}/players")]
    public async Task<ActionResult<SessionResponse>> AddPlayer(Guid id, AddSessionPlayerRequest request)
        => Ok(await service.AddPlayerAsync(id, request.PlayerId!.Value));

    [HttpPost("{id:guid}/players/{playerId:guid}/refills")]
    public async Task<ActionResult<SessionResponse>> AddRefill(Guid id, Guid playerId)
        => Ok(await service.AddRefillAsync(id, playerId));

    [HttpPost("{id:guid}/buy-ins/{buyInId:guid}/void")]
    public async Task<ActionResult<SessionResponse>> VoidBuyIn(Guid id, Guid buyInId)
        => Ok(await service.VoidBuyInAsync(id, buyInId));
}
