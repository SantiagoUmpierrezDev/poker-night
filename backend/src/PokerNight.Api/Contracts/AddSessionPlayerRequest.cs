using System.ComponentModel.DataAnnotations;

namespace PokerNight.Api.Contracts;

public record AddSessionPlayerRequest
(
    [Required] Guid? PlayerId
);
